import { CanvasItem, DriveFileInfo, SketchMindProject } from '../types';

declare global {
  interface Window {
    google?: any;
    gapi?: any;
  }
}

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

let driveAccessToken: string | null = null;

export function setDriveAccessToken(token: string | null) {
  driveAccessToken = token;
  if (token) {
    localStorage.setItem('sketchmind_drive_token', token);
  } else {
    localStorage.removeItem('sketchmind_drive_token');
  }
}

export function getDriveAccessToken(): string | null {
  if (!driveAccessToken) {
    driveAccessToken = localStorage.getItem('sketchmind_drive_token');
  }
  return driveAccessToken;
}

/**
 * Request OAuth Access Token from Google Identity Services
 */
export async function requestDriveToken(clientId?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      reject(new Error('Google Identity Services script not loaded. Please ensure you are connected to the internet.'));
      return;
    }

    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId || '681120401736-v55j7rsq089u0j158r0c655n5pvg3p88.apps.googleusercontent.com',
        scope: DRIVE_SCOPE,
        callback: (tokenResponse: any) => {
          if (tokenResponse.error) {
            reject(new Error(tokenResponse.error_description || tokenResponse.error));
            return;
          }
          if (tokenResponse.access_token) {
            setDriveAccessToken(tokenResponse.access_token);
            resolve(tokenResponse.access_token);
          } else {
            reject(new Error('No access token received.'));
          }
        },
      });

      client.requestAccessToken();
    } catch (err: any) {
      reject(err);
    }
  });
}

/**
 * List SketchMind files from Google Drive
 */
export async function listDriveSketches(token: string): Promise<DriveFileInfo[]> {
  const query = encodeURIComponent("name contains '.sketchmind' and trashed=false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType,modifiedTime,size,thumbnailLink)&orderBy=modifiedTime desc`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    if (res.status === 401) {
      setDriveAccessToken(null);
      throw new Error('Google Drive session expired. Please reconnect.');
    }
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to fetch files (${res.status})`);
  }

  const data = await res.json();
  return data.files || [];
}

/**
 * Save SketchMind project to Google Drive as a multipart file (.sketchmind JSON + thumbnail)
 */
export async function saveSketchToDrive(
  token: string,
  fileName: string,
  project: SketchMindProject,
  existingFileId?: string
): Promise<{ id: string; name: string }> {
  const safeName = fileName.endsWith('.sketchmind') ? fileName : `${fileName}.sketchmind`;
  const fileContent = JSON.stringify(project, null, 2);

  const metadata = {
    name: safeName,
    mimeType: 'application/json',
    description: 'SketchMind Collaborative Whiteboard Document',
  };

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    fileContent +
    closeDelimiter;

  let url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
  let method = 'POST';

  if (existingFileId) {
    url = `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`;
    method = 'PATCH';
  }

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartRequestBody,
  });

  if (!res.ok) {
    if (res.status === 401) {
      setDriveAccessToken(null);
      throw new Error('Google Drive authorization expired. Please sign in again.');
    }
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to save to Google Drive (${res.status})`);
  }

  const result = await res.json();
  return { id: result.id, name: result.name };
}

/**
 * Load SketchMind file content from Google Drive
 */
export async function loadSketchFromDrive(token: string, fileId: string): Promise<SketchMindProject> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    if (res.status === 401) {
      setDriveAccessToken(null);
      throw new Error('Session expired. Please reconnect to Google Drive.');
    }
    throw new Error(`Failed to load file from Drive (${res.status})`);
  }

  const data = await res.json();
  return data as SketchMindProject;
}

/**
 * Export canvas directly as PNG image download
 */
export function exportCanvasAsPNG(canvas: HTMLCanvasElement, filename: string = 'sketchmind-drawing.png') {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/**
 * Export canvas elements as SVG
 */
export function exportCanvasAsSVG(
  items: CanvasItem[],
  width: number,
  height: number,
  filename: string = 'sketchmind.svg',
  bgColor: string = '#ffffff'
) {
  let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">\n`;
  svgContent += `  <defs>\n`;
  svgContent += `    <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">\n`;
  svgContent += `      <polygon points="0 0, 10 3.5, 0 7" fill="#6366f1"/>\n`;
  svgContent += `    </marker>\n`;
  svgContent += `  </defs>\n`;
  svgContent += `  <rect width="100%" height="100%" fill="${bgColor}"/>\n`;

  for (const item of items) {
    if (item.type === 'stroke') {
      if (item.points.length < 2) continue;
      const pts = item.points.map((p) => `${p.x},${p.y}`).join(' ');
      svgContent += `  <polyline points="${pts}" fill="none" stroke="${item.color}" stroke-width="${item.size}" stroke-linecap="round" stroke-linejoin="round" opacity="${item.opacity || 1}"/>\n`;
    } else if (item.type === 'shape') {
      const { shape, x, y, width: w, height: h, color, fill, strokeWidth } = item;
      const f = fill && fill !== 'transparent' ? fill : 'none';
      if (shape === 'circle') {
        const r = Math.min(w, h) / 2;
        svgContent += `  <circle cx="${x + w / 2}" cy="${y + h / 2}" r="${r}" fill="${f}" stroke="${color}" stroke-width="${strokeWidth}"/>\n`;
      } else if (shape === 'ellipse') {
        svgContent += `  <ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${f}" stroke="${color}" stroke-width="${strokeWidth}"/>\n`;
      } else if (shape === 'square' || shape === 'rectangle') {
        svgContent += `  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${f}" stroke="${color}" stroke-width="${strokeWidth}"/>\n`;
      } else if (shape === 'triangle') {
        const p1 = `${x + w / 2},${y}`;
        const p2 = `${x},${y + h}`;
        const p3 = `${x + w},${y + h}`;
        svgContent += `  <polygon points="${p1} ${p2} ${p3}" fill="${f}" stroke="${color}" stroke-width="${strokeWidth}"/>\n`;
      } else if (shape === 'diamond') {
        const p1 = `${x + w / 2},${y}`;
        const p2 = `${x + w},${y + h / 2}`;
        const p3 = `${x + w / 2},${y + h}`;
        const p4 = `${x},${y + h / 2}`;
        svgContent += `  <polygon points="${p1} ${p2} ${p3} ${p4}" fill="${f}" stroke="${color}" stroke-width="${strokeWidth}"/>\n`;
      } else if (shape === 'star') {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const spikes = 5;
        const outerRadius = Math.min(w, h) / 2;
        const innerRadius = outerRadius * 0.45;
        const pts: string[] = [];
        let rot = (Math.PI / 2) * 3;
        const step = Math.PI / spikes;
        for (let i = 0; i < spikes; i++) {
          pts.push(`${cx + Math.cos(rot) * outerRadius},${cy + Math.sin(rot) * outerRadius}`);
          rot += step;
          pts.push(`${cx + Math.cos(rot) * innerRadius},${cy + Math.sin(rot) * innerRadius}`);
          rot += step;
        }
        svgContent += `  <polygon points="${pts.join(' ')}" fill="${f}" stroke="${color}" stroke-width="${strokeWidth}"/>\n`;
      } else if (shape === 'arrow') {
        const angle = Math.atan2(h, w);
        const headlen = 16;
        const toX = x + w;
        const toY = y + h;
        const a1X = toX - headlen * Math.cos(angle - Math.PI / 6);
        const a1Y = toY - headlen * Math.sin(angle - Math.PI / 6);
        const a2X = toX - headlen * Math.cos(angle + Math.PI / 6);
        const a2Y = toY - headlen * Math.sin(angle + Math.PI / 6);
        svgContent += `  <line x1="${x}" y1="${y}" x2="${toX}" y2="${toY}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round"/>\n`;
        svgContent += `  <polygon points="${toX},${toY} ${a1X},${a1Y} ${a2X},${a2Y}" fill="${color}"/>\n`;
      } else if (shape === 'line') {
        svgContent += `  <line x1="${x}" y1="${y}" x2="${x + w}" y2="${y + h}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round"/>\n`;
      }
    } else if (item.type === 'sticky') {
      svgContent += `  <rect x="${item.x}" y="${item.y}" width="${item.width}" height="${item.height}" rx="12" fill="${item.color}" stroke="#e2e8f0" stroke-width="1"/>\n`;
      const lines = (item.text || '').split('\n');
      svgContent += `  <text x="${item.x + 14}" y="${item.y + 24}" fill="${item.textColor || '#1e293b'}" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="500">\n`;
      lines.forEach((line, idx) => {
        const clean = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        svgContent += `    <tspan x="${item.x + 14}" dy="${idx === 0 ? 0 : 18}">${clean}</tspan>\n`;
      });
      svgContent += `  </text>\n`;
    } else if (item.type === 'text') {
      const lines = (item.text || '').split('\n');
      const fontSize = item.fontSize || 18;
      svgContent += `  <text x="${item.x}" y="${item.y + fontSize}" fill="${item.color || '#0f172a'}" font-family="Plus Jakarta Sans, sans-serif" font-size="${fontSize}" font-weight="600">\n`;
      lines.forEach((line, idx) => {
        const clean = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        svgContent += `    <tspan x="${item.x}" dy="${idx === 0 ? 0 : fontSize * 1.2}">${clean}</tspan>\n`;
      });
      svgContent += `  </text>\n`;
    }
  }

  svgContent += '</svg>';

  const blob = new Blob([svgContent], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Export project as JSON
 */
export function exportProjectAsJSON(project: SketchMindProject, filename: string = 'sketchmind-project.json') {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
}
