import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Lazy Gemini API Client initialization
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// Multi-model resilient generation with exponential backoff & fallback cascade
async function generateWithModelFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    config: any;
  }
): Promise<{ text: string; modelUsed: string }> {
  // Ordered list of models to try in case of 503 (high demand) or 429 (rate spikes)
  const candidateModels = ['gemini-3.7-flash', 'gemini-flash-latest', 'gemini-3.1-flash-lite'];
  let lastError: any = null;

  for (const model of candidateModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: params.contents,
          config: params.config,
        });

        const text = response.text || '';
        return { text, modelUsed: model };
      } catch (err: any) {
        lastError = err;
        const errString = `${err?.message || ''} ${err?.status || ''} ${JSON.stringify(err || {})}`;
        const isTransient =
          err?.status === 503 ||
          errString.includes('503') ||
          errString.includes('high demand') ||
          errString.includes('UNAVAILABLE') ||
          err?.status === 429 ||
          errString.includes('429') ||
          errString.includes('RESOURCE_EXHAUSTED') ||
          errString.includes('overloaded');

        if (isTransient && attempt === 0) {
          // Jittered backoff (400-800ms) before retry
          await new Promise((resolve) => setTimeout(resolve, 400 + Math.random() * 400));
          continue;
        }

        // Move to next candidate model if transient error
        if (isTransient) {
          console.warn(`[Gemini] Model ${model} unavailable (transient error). Cascading to next candidate model...`);
          break;
        } else {
          // If non-transient, throw immediately
          throw err;
        }
      }
    }
  }

  throw lastError;
}

interface RoomData {
  users: Map<string, { id: string; name: string; color: string; cursor?: { x: number; y: number } }>;
  history: any[];
  created: number;
}

const rooms = new Map<string, RoomData>();

function getOrCreateRoom(roomId: string): RoomData {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, {
      users: new Map(),
      history: [],
      created: Date.now(),
    });
  }
  return rooms.get(roomId)!;
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 5e6, // 5MB buffer for large sketches
  });

  app.use(express.json({ limit: '10mb' }));

  // REST API Endpoints
  // 1. Generate new room ID
  app.get('/api/room', (req, res) => {
    const roomId = uuidv4();
    getOrCreateRoom(roomId);
    res.json({ roomId });
  });

  // 2. Room status
  app.get('/api/rooms/:roomId', (req, res) => {
    const { roomId } = req.params;
    const room = rooms.get(roomId);
    if (!room) {
      return res.status(404).json({ error: 'Room not found', roomId });
    }
    res.json({
      roomId,
      usersCount: room.users.size,
      itemsCount: room.history.length,
      created: room.created,
    });
  });

  // 3. Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', activeRooms: rooms.size, timestamp: Date.now() });
  });

  // 4. Generative AI Whiteboard Engine (with resilient multi-model fallback)
  app.post('/api/ai/generate', async (req, res) => {
    const { prompt, canvasWidth = 1000, canvasHeight = 700 } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Missing prompt in request body' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini AI key is not configured on server',
        fallback: true,
      });
    }

    try {
      const systemInstruction = `You are SketchMind AI Whiteboard Architect.
Convert the user's natural language request into a beautifully formatted 2D diagram, flowchart, mind map, sticky note cluster, or shape layout.
Canvas bounds: width = ${canvasWidth}, height = ${canvasHeight}. Center objects around (${Math.floor(canvasWidth / 2)}, ${Math.floor(canvasHeight / 2)}).
Available item types:
1. 'shape': { id: string, type: 'shape', shape: 'circle'|'rectangle'|'square'|'triangle'|'diamond'|'star'|'arrow'|'line'|'ellipse', x: number, y: number, width: number, height: number, color: hex string, fill: 'transparent'|hex string, strokeWidth: number }
2. 'sticky': { id: string, type: 'sticky', x: number, y: number, width: number, height: number, color: hex string (e.g., #fef08a, #bfdbfe, #bbf7d0, #fbcfe8, #fed7aa), textColor: '#1e293b', text: string }
3. 'text': { id: string, type: 'text', x: number, y: number, text: string, color: hex string, fontSize: number, fontFamily: 'sans-serif' }

Output clean JSON with this exact structure:
{
  "summary": "Brief 1-sentence description of generated diagram",
  "items": Array<CanvasItem>
}`;

      const { text: responseText } = await generateWithModelFallback(ai, {
        contents: `Create whiteboard items for: "${prompt}"`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      });

      let cleaned = (responseText || '').trim();
      if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      }

      const parsed = JSON.parse(cleaned || '{}');

      // Ensure every item has unique id and timestamp
      const items = (parsed.items || []).map((item: any) => ({
        ...item,
        id: item.id || 'ai_' + Math.random().toString(36).substring(2, 9),
        timestamp: Date.now(),
      }));

      res.json({
        success: true,
        summary: parsed.summary || `Generated whiteboard layout for "${prompt}"`,
        items,
      });
    } catch (err: any) {
      console.error('Gemini AI generation error:', err);
      const isTransient =
        err?.status === 503 ||
        err?.message?.includes('503') ||
        err?.message?.includes('high demand') ||
        err?.message?.includes('UNAVAILABLE');

      res.status(isTransient ? 503 : 500).json({
        error: isTransient
          ? 'Gemini AI is currently experiencing high demand. Using instant local layout engine...'
          : (err.message || 'Failed to generate whiteboard items with Gemini AI'),
        fallback: true,
      });
    }
  });

  // 5. Gemini AI Interactive Whiteboard Assistant Chat (with resilient multi-model fallback)
  app.post('/api/ai/chat', async (req, res) => {
    const { messages = [], whiteboardContext = '' } = req.body;
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        reply: "Gemini AI is not configured on this server.",
      });
    }

    try {
      const userLastMessage = messages[messages.length - 1]?.content || 'Hello';
      const historySummary = messages
        .slice(0, -1)
        .map((m: any) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
        .join('\n');

      const systemInstruction = `You are SketchMind Co-Pilot, an intelligent AI collaborator on a real-time digital whiteboard.
You help users brainstorm ideas, plan software architectures, organize mind maps, critique sketches, write sticky notes, and summarize meetings.
Current Whiteboard Items Summary: ${whiteboardContext || 'Empty canvas'}

When the user asks for new ideas or components to place on the board, offer constructive recommendations and formatted concepts. Keep your tone concise, professional, and directly actionable.`;

      const prompt = historySummary
        ? `${historySummary}\nUser: ${userLastMessage}`
        : userLastMessage;

      const { text: replyText } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction,
          temperature: 0.7,
        },
      });

      res.json({
        reply: replyText || 'I am here to help you brainstorm and design on your whiteboard.',
      });
    } catch (err: any) {
      console.error('Gemini Chat error:', err);
      const isTransient =
        err?.status === 503 ||
        err?.message?.includes('503') ||
        err?.message?.includes('high demand') ||
        err?.message?.includes('UNAVAILABLE');

      res.status(isTransient ? 503 : 500).json({
        reply: isTransient
          ? 'Gemini servers are currently experiencing a brief spike in traffic. Please ask again in a moment!'
          : 'Sorry, I encountered an error connecting to Gemini AI. Please try again.',
      });
    }
  });

  // WebSocket / Socket.io Event Handling
  io.on('connection', (socket) => {
    let currentRoomId: string | null = null;
    let currentUserId = socket.id;

    // Join room
    socket.on('join-room', (payload: { roomId: string; user?: { name: string; color: string } }) => {
      const { roomId, user } = payload || {};
      if (!roomId) return;

      currentRoomId = roomId;
      socket.join(roomId);

      const room = getOrCreateRoom(roomId);
      const userInfo = {
        id: socket.id,
        name: user?.name || `User ${socket.id.substring(0, 4)}`,
        color: user?.color || '#3b82f6',
      };
      room.users.set(socket.id, userInfo);

      // Send complete drawing history to the joining client
      socket.emit('load-drawings', room.history);

      // Broadcast user count and joined notification to everyone in room
      io.to(roomId).emit('user-count', { count: room.users.size });
      socket.to(roomId).emit('user-joined', userInfo);
    });

    // Real-time drawing stroke events
    socket.on('draw', (data: any) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId) return;

      const room = getOrCreateRoom(roomId);

      // Persist stroke chunk or complete stroke in room history
      if (data.type === 'stroke-complete' || (data.type === 'end' && data.stroke)) {
        room.history.push(data.stroke || data);
      } else if (data.type === 'move' || data.type === 'start') {
        // Stream real-time stroke to peers
      }

      // Broadcast stroke event to all other clients in room
      socket.to(roomId).emit('draw', data);
    });

    // Shape placement events (AI generated, manual vector shapes, sticky notes)
    socket.on('shape', (data: any) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId || !data?.item) return;

      const room = getOrCreateRoom(roomId);
      room.history.push(data.item);

      // Broadcast shape to all other clients
      socket.to(roomId).emit('shape', data);
    });

    // Replace rough stroke with recognized AI shape
    socket.on('replace-stroke', (data: { roomId: string; strokeId: string; newShape: any }) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId) return;

      const room = getOrCreateRoom(roomId);
      const index = room.history.findIndex((item) => item.id === data.strokeId);
      if (index !== -1) {
        room.history[index] = data.newShape;
      } else {
        room.history.push(data.newShape);
      }

      // Broadcast replacement to other clients
      socket.to(roomId).emit('replace-stroke', data);
    });

    // Update item properties (position, text, color, dimensions)
    socket.on('update-item', (data: { roomId: string; id: string; updates: any }) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId || !data?.id) return;

      const room = getOrCreateRoom(roomId);
      const index = room.history.findIndex((item) => item.id === data.id);
      if (index !== -1) {
        room.history[index] = { ...room.history[index], ...data.updates };
      }

      // Broadcast update to all other clients in room
      socket.to(roomId).emit('update-item', data);
    });

    // Clear entire canvas
    socket.on('clear', (data: { roomId: string }) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId) return;

      const room = getOrCreateRoom(roomId);
      room.history = [];

      io.to(roomId).emit('clear');
    });

    // Undo last action in room
    socket.on('undo', (data: { roomId: string; itemId?: string }) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId) return;

      const room = getOrCreateRoom(roomId);
      if (data.itemId) {
        room.history = room.history.filter((i) => i.id !== data.itemId);
      } else if (room.history.length > 0) {
        room.history.pop();
      }

      io.to(roomId).emit('load-drawings', room.history);
    });

    // Real-time cursor coordinates
    socket.on('cursor', (data: { roomId: string; x: number; y: number; name?: string; color?: string }) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId) return;

      const room = rooms.get(roomId);
      const user = room?.users.get(socket.id);

      socket.to(roomId).emit('cursor', {
        userId: socket.id,
        x: data.x,
        y: data.y,
        name: data.name || user?.name || `User ${socket.id.substring(0, 4)}`,
        color: data.color || user?.color || '#6366f1',
      });
    });

    // Real-time collaborative room chat messages
    socket.on('chat-message', (data: { roomId: string; id: string; sender: string; text: string; time: number; color?: string }) => {
      const roomId = data?.roomId || currentRoomId;
      if (!roomId) return;
      socket.to(roomId).emit('chat-message', data);
    });

    // Disconnect handler
    socket.on('disconnect', () => {
      if (currentRoomId && rooms.has(currentRoomId)) {
        const room = rooms.get(currentRoomId)!;
        room.users.delete(socket.id);
        io.to(currentRoomId).emit('user-count', { count: room.users.size });
        io.to(currentRoomId).emit('user-left', { id: socket.id });
      }
    });
  });

  // Vite middleware for development or Static bundle for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SketchMind Server listening on port ${PORT}`);
  });
}

startServer();
