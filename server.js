import http from 'node:http';
import { WebSocketServer } from 'ws';
import worker from './worker.js';

const port = Number(process.env.PORT || 3000);
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/' || url.pathname === '/index.html') {
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-cache',
    });
    response.end(worker.html);
    return;
  }
  if (url.pathname === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ ok: true, rooms: worker.rooms.size }));
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('Not found');
});

const webSocketServer = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }
  webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
    const adapter = {
      get readyState() {
        return webSocket.readyState;
      },
      accept() {},
      send(data) {
        if (webSocket.readyState === 1) webSocket.send(data);
      },
      addEventListener(type, listener) {
        if (type === 'message') {
          webSocket.on('message', (data) => listener({ data: data.toString() }));
        } else if (type === 'close') {
          webSocket.on('close', listener);
        } else if (type === 'error') {
          webSocket.on('error', listener);
        }
      },
    };
    worker.handleSocket(adapter);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Chess 3D listening on port ${port}`);
});
