const FILES = 'abcdefgh';
const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAGONALS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const STRAIGHTS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const otherColor = (color) => color === 'w' ? 'b' : 'w';
const rowOf = (square) => Math.floor(square / 8);
const colOf = (square) => square % 8;
const inside = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
const squareName = (square) => FILES[square % 8] + (8 - Math.floor(square / 8));
const squareIndex = (name) => {
  if (typeof name !== 'string' || !/^[a-h][1-8]$/.test(name)) return -1;
  return (8 - Number(name[1])) * 8 + FILES.indexOf(name[0]);
};

class ChessGame {
  constructor() {
    this.board = Array(64).fill(null);
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null;
    this.halfmove = 0;
    this.fullmove = 1;
    this.nextId = 1;
    this.lastMove = null;
    this.captured = { w: [], b: [] };
    this.positionCounts = new Map();
    this.setup();
    this.recordPosition();
  }

  setup() {
    const backRank = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let col = 0; col < 8; col += 1) {
      this.place(this.createPiece('b', backRank[col]), col);
      this.place(this.createPiece('b', 'p'), 8 + col);
      this.place(this.createPiece('w', 'p'), 48 + col);
      this.place(this.createPiece('w', backRank[col]), 56 + col);
    }
  }

  createPiece(color, type) {
    const piece = { id: color + type + this.nextId, type, color, square: -1 };
    this.nextId += 1;
    return piece;
  }

  place(piece, square) {
    piece.square = square;
    this.board[square] = piece;
  }

  findKing(color) {
    for (let square = 0; square < 64; square += 1) {
      const piece = this.board[square];
      if (piece && piece.color === color && piece.type === 'k') return square;
    }
    return -1;
  }

  isAttacked(square, byColor) {
    const row = rowOf(square);
    const col = colOf(square);
    const pawnRow = byColor === 'w' ? row + 1 : row - 1;
    if (inside(pawnRow, col - 1)) {
      const pawn = this.board[pawnRow * 8 + col - 1];
      if (pawn && pawn.color === byColor && pawn.type === 'p') return true;
    }
    if (inside(pawnRow, col + 1)) {
      const pawn = this.board[pawnRow * 8 + col + 1];
      if (pawn && pawn.color === byColor && pawn.type === 'p') return true;
    }
    for (const [dr, dc] of KNIGHT_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (!inside(r, c)) continue;
      const piece = this.board[r * 8 + c];
      if (piece && piece.color === byColor && piece.type === 'n') return true;
    }
    for (const [dr, dc] of KING_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (!inside(r, c)) continue;
      const piece = this.board[r * 8 + c];
      if (piece && piece.color === byColor && piece.type === 'k') return true;
    }
    const rays = [
      ...DIAGONALS.map(([dr, dc]) => ({ dr, dc, types: 'bq' })),
      ...STRAIGHTS.map(([dr, dc]) => ({ dr, dc, types: 'rq' })),
    ];
    for (const ray of rays) {
      let r = row + ray.dr;
      let c = col + ray.dc;
      while (inside(r, c)) {
        const piece = this.board[r * 8 + c];
        if (piece) {
          if (piece.color === byColor && ray.types.includes(piece.type)) return true;
          break;
        }
        r += ray.dr;
        c += ray.dc;
      }
    }
    return false;
  }

  inCheck(color) {
    const king = this.findKing(color);
    return king < 0 || this.isAttacked(king, otherColor(color));
  }

  addMove(moves, from, to, extra = {}) {
    const piece = this.board[from];
    const target = this.board[to];
    if (!piece || (target && target.color === piece.color)) return;
    const move = { from, to, color: piece.color, piece: piece.type };
    if (target) move.captured = target.type;
    Object.assign(move, extra);
    moves.push(move);
  }

  addPawnMove(moves, from, to, extra = {}) {
    const piece = this.board[from];
    const promotionRow = piece.color === 'w' ? 0 : 7;
    if (rowOf(to) === promotionRow) {
      for (const promotion of ['q', 'r', 'b', 'n']) {
        this.addMove(moves, from, to, { ...extra, promotion });
      }
    } else {
      this.addMove(moves, from, to, extra);
    }
  }

  addCastlingMoves(color, from, moves) {
    const enemy = otherColor(color);
    if (from !== (color === 'w' ? 60 : 4) || this.isAttacked(from, enemy)) return;
    if (color === 'w') {
      const rook = (square) => this.board[square] && this.board[square].color === 'w' && this.board[square].type === 'r';
      if (this.castling.wK && rook(63) && !this.board[61] && !this.board[62] && !this.isAttacked(61, enemy) && !this.isAttacked(62, enemy)) {
        moves.push({ from, to: 62, color, piece: 'k', castle: 'K' });
      }
      if (this.castling.wQ && rook(56) && !this.board[59] && !this.board[58] && !this.board[57] && !this.isAttacked(59, enemy) && !this.isAttacked(58, enemy)) {
        moves.push({ from, to: 58, color, piece: 'k', castle: 'Q' });
      }
    } else {
      const rook = (square) => this.board[square] && this.board[square].color === 'b' && this.board[square].type === 'r';
      if (this.castling.bK && rook(7) && !this.board[5] && !this.board[6] && !this.isAttacked(5, enemy) && !this.isAttacked(6, enemy)) {
        moves.push({ from, to: 6, color, piece: 'k', castle: 'K' });
      }
      if (this.castling.bQ && rook(0) && !this.board[3] && !this.board[2] && !this.board[1] && !this.isAttacked(3, enemy) && !this.isAttacked(2, enemy)) {
        moves.push({ from, to: 2, color, piece: 'k', castle: 'Q' });
      }
    }
  }

  generatePseudoMoves(color) {
    const moves = [];
    for (let from = 0; from < 64; from += 1) {
      const piece = this.board[from];
      if (!piece || piece.color !== color) continue;
      const row = rowOf(from);
      const col = colOf(from);
      if (piece.type === 'p') {
        const direction = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const oneRow = row + direction;
        if (inside(oneRow, col) && !this.board[oneRow * 8 + col]) {
          this.addPawnMove(moves, from, oneRow * 8 + col);
          const twoRow = row + direction * 2;
          if (row === startRow && inside(twoRow, col) && !this.board[twoRow * 8 + col]) {
            this.addMove(moves, from, twoRow * 8 + col, { double: true });
          }
        }
        for (const dc of [-1, 1]) {
          const r = row + direction;
          const c = col + dc;
          if (!inside(r, c)) continue;
          const to = r * 8 + c;
          const target = this.board[to];
          if (target && target.color !== color) {
            this.addPawnMove(moves, from, to);
          } else if (!target && this.enPassant === to) {
            this.addPawnMove(moves, from, to, { enPassant: true, captured: 'p' });
          }
        }
      } else if (piece.type === 'n') {
        for (const [dr, dc] of KNIGHT_STEPS) {
          const r = row + dr;
          const c = col + dc;
          if (inside(r, c)) this.addMove(moves, from, r * 8 + c);
        }
      } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
        const directions = piece.type === 'b' ? DIAGONALS : piece.type === 'r' ? STRAIGHTS : [...DIAGONALS, ...STRAIGHTS];
        for (const [dr, dc] of directions) {
          let r = row + dr;
          let c = col + dc;
          while (inside(r, c)) {
            const to = r * 8 + c;
            const target = this.board[to];
            if (target && target.color === color) break;
            this.addMove(moves, from, to);
            if (target) break;
            r += dr;
            c += dc;
          }
        }
      } else if (piece.type === 'k') {
        for (const [dr, dc] of KING_STEPS) {
          const r = row + dr;
          const c = col + dc;
          if (inside(r, c)) this.addMove(moves, from, r * 8 + c);
        }
        this.addCastlingMoves(color, from, moves);
      }
    }
    return moves;
  }

  updateCastlingRights(piece, from, capturedPiece, capturedSquare) {
    if (piece.type === 'k') {
      if (piece.color === 'w') {
        this.castling.wK = false;
        this.castling.wQ = false;
      } else {
        this.castling.bK = false;
        this.castling.bQ = false;
      }
    }
    if (piece.type === 'r') {
      if (from === 63) this.castling.wK = false;
      if (from === 56) this.castling.wQ = false;
      if (from === 7) this.castling.bK = false;
      if (from === 0) this.castling.bQ = false;
    }
    if (capturedPiece && capturedPiece.type === 'r') {
      if (capturedSquare === 63) this.castling.wK = false;
      if (capturedSquare === 56) this.castling.wQ = false;
      if (capturedSquare === 7) this.castling.bK = false;
      if (capturedSquare === 0) this.castling.bQ = false;
    }
  }

  makeMove(move) {
    const piece = this.board[move.from];
    const capturedSquare = move.enPassant ? move.to + (piece.color === 'w' ? 8 : -8) : move.to;
    const capturedPiece = this.board[capturedSquare] || null;
    const undo = {
      move,
      piece,
      from: move.from,
      oldType: piece.type,
      capturedPiece,
      capturedSquare,
      castling: { ...this.castling },
      enPassant: this.enPassant,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      turn: this.turn,
      rook: null,
    };
    this.board[move.from] = null;
    if (capturedPiece) this.board[capturedSquare] = null;
    piece.square = move.to;
    piece.type = move.promotion || piece.type;
    this.board[move.to] = piece;
    if (move.castle) {
      const kingside = move.to === 62 || move.to === 6;
      const rookFrom = kingside ? move.from + 3 : move.from - 4;
      const rookTo = kingside ? move.from + 1 : move.from - 1;
      const rook = this.board[rookFrom];
      this.board[rookFrom] = null;
      rook.square = rookTo;
      this.board[rookTo] = rook;
      undo.rook = { rook, from: rookFrom, to: rookTo };
    }
    this.updateCastlingRights(piece, move.from, capturedPiece, capturedSquare);
    this.enPassant = move.double ? Math.floor((move.from + move.to) / 2) : null;
    this.halfmove = move.piece === 'p' || capturedPiece ? 0 : this.halfmove + 1;
    if (piece.color === 'b') this.fullmove += 1;
    this.turn = otherColor(this.turn);
    return undo;
  }

  undoMove(undo) {
    this.board[undo.move.to] = null;
    this.board[undo.from] = undo.piece;
    undo.piece.square = undo.from;
    undo.piece.type = undo.oldType;
    if (undo.capturedPiece) this.board[undo.capturedSquare] = undo.capturedPiece;
    if (undo.rook) {
      this.board[undo.rook.to] = null;
      this.board[undo.rook.from] = undo.rook.rook;
      undo.rook.rook.square = undo.rook.from;
    }
    this.castling = undo.castling;
    this.enPassant = undo.enPassant;
    this.halfmove = undo.halfmove;
    this.fullmove = undo.fullmove;
    this.turn = undo.turn;
  }

  legalMoves(color = this.turn) {
    const previousTurn = this.turn;
    this.turn = color;
    const legal = [];
    for (const move of this.generatePseudoMoves(color)) {
      const undo = this.makeMove(move);
      if (!this.inCheck(color)) legal.push(move);
      this.undoMove(undo);
    }
    this.turn = previousTurn;
    return legal;
  }

  positionKey() {
    let key = this.turn + '|';
    for (let square = 0; square < 64; square += 1) {
      const piece = this.board[square];
      key += piece ? square + piece.color + piece.type : '-';
    }
    key += '|' + (this.castling.wK ? 'K' : '') + (this.castling.wQ ? 'Q' : '') + (this.castling.bK ? 'k' : '') + (this.castling.bQ ? 'q' : '');
    key += '|' + (this.enPassant === null ? '-' : this.enPassant);
    return key;
  }

  recordPosition() {
    const key = this.positionKey();
    this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
  }

  insufficientMaterial() {
    const pieces = this.board.filter(Boolean);
    if (pieces.some((piece) => ['p', 'r', 'q'].includes(piece.type))) return false;
    const minors = pieces.filter((piece) => ['b', 'n'].includes(piece.type));
    if (minors.length <= 1) return true;
    if (minors.every((piece) => piece.type === 'b')) {
      const squareColors = new Set(minors.map((piece) => (rowOf(piece.square) + colOf(piece.square)) % 2));
      if (squareColors.size === 1) return true;
    }
    return false;
  }

  getStatus() {
    const legal = this.legalMoves(this.turn);
    const check = this.inCheck(this.turn);
    if (legal.length === 0) {
      return check
        ? { type: 'checkmate', winner: otherColor(this.turn), check: true }
        : { type: 'stalemate', winner: null, check: false };
    }
    if (this.halfmove >= 100) return { type: 'draw', reason: 'fifty', winner: null, check };
    if ((this.positionCounts.get(this.positionKey()) || 0) >= 3) return { type: 'draw', reason: 'repetition', winner: null, check };
    if (this.insufficientMaterial()) return { type: 'draw', reason: 'material', winner: null, check };
    return { type: check ? 'check' : 'playing', winner: null, check };
  }

  playMove(fromName, toName, promotion) {
    const from = squareIndex(fromName);
    const to = squareIndex(toName);
    if (from < 0 || to < 0) return { error: 'Некоректна клітинка' };
    const candidates = this.legalMoves(this.turn).filter((move) => move.from === from && move.to === to);
    let move = candidates.find((candidate) => !candidate.promotion);
    if (candidates.some((candidate) => candidate.promotion)) {
      const selected = promotion || 'q';
      move = candidates.find((candidate) => candidate.promotion === selected);
    }
    if (!move) return { error: 'Хід заборонений правилами' };
    const capturedSquare = move.enPassant ? to + (move.color === 'w' ? 8 : -8) : to;
    const capturedPiece = this.board[capturedSquare] || null;
    const record = {
      from: fromName,
      to: toName,
      color: move.color,
      piece: move.piece,
      captured: capturedPiece ? capturedPiece.type : null,
      promotion: move.promotion || null,
      castle: move.castle || null,
      enPassant: Boolean(move.enPassant),
    };
    this.makeMove(move);
    if (capturedPiece) this.captured[move.color].push({ type: capturedPiece.type, color: capturedPiece.color });
    this.lastMove = record;
    this.recordPosition();
    return { state: this.getState() };
  }

  getLegalMoves(name) {
    const from = squareIndex(name);
    if (from < 0) return [];
    const seen = new Set();
    return this.legalMoves(this.turn)
      .filter((move) => move.from === from)
      .filter((move) => {
        if (seen.has(move.to)) return false;
        seen.add(move.to);
        return true;
      })
      .map((move) => ({
        to: squareName(move.to),
        promotion: move.promotion || null,
        capture: Boolean(move.captured),
      }));
  }

  getState() {
    const pieces = [];
    for (let square = 0; square < 64; square += 1) {
      const piece = this.board[square];
      if (piece) pieces.push({ id: piece.id, type: piece.type, color: piece.color, square: squareName(square) });
    }
    return {
      pieces,
      turn: this.turn,
      castling: { ...this.castling },
      enPassant: this.enPassant === null ? null : squareName(this.enPassant),
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      lastMove: this.lastMove,
      captured: { w: [...this.captured.w], b: [...this.captured.b] },
      status: this.getStatus(),
    };
  }
}

const rooms = new Map();
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const send = (socket, payload) => {
  if (socket.readyState === 1) socket.send(JSON.stringify(payload));
};

const playerInfo = (room) => ({ w: Boolean(room.players.w), b: Boolean(room.players.b) });
const roomState = (room) => ({ ...room.game.getState(), gameId: room.code + ':' + room.gameVersion, room: room.code });

const roomSockets = (room) => [room.players.w, room.players.b, ...room.spectators].filter(Boolean);

const broadcastState = (room) => {
  const payload = { type: 'state', state: roomState(room), players: playerInfo(room) };
  for (const socket of roomSockets(room)) send(socket, payload);
};

const makeRoomCode = () => {
  let code = '';
  const values = crypto.getRandomValues(new Uint8Array(5));
  for (const value of values) code += CODE_ALPHABET[value % CODE_ALPHABET.length];
  return code;
};

const leaveRoom = (socket) => {
  const meta = socket.meta;
  if (!meta) return;
  const room = rooms.get(meta.room);
  socket.meta = null;
  if (!room) return;
  if (room.players.w === socket) room.players.w = null;
  if (room.players.b === socket) room.players.b = null;
  room.spectators.delete(socket);
  if (!room.players.w && !room.players.b && room.spectators.size === 0) {
    rooms.delete(room.code);
  } else {
    broadcastState(room);
  }
};

const joinRoom = (socket, requestedCode) => {
  leaveRoom(socket);
  const clean = String(requestedCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  let code = clean;
  if (!code) {
    do {
      code = makeRoomCode();
    } while (rooms.has(code));
  }
  let room = rooms.get(code);
  if (!room) {
    room = { code, players: { w: null, b: null }, spectators: new Set(), game: new ChessGame(), gameVersion: 0 };
    rooms.set(code, room);
  }
  let color = 's';
  if (room.players.w === socket || room.players.b === socket) {
    color = room.players.w === socket ? 'w' : 'b';
  } else if (!room.players.w) {
    room.players.w = socket;
    color = 'w';
  } else if (!room.players.b) {
    room.players.b = socket;
    color = 'b';
  } else {
    room.spectators.add(socket);
  }
  socket.meta = { room: code, color };
  send(socket, { type: 'joined', room: code, color, state: roomState(room), players: playerInfo(room) });
  broadcastState(room);
};

const handleMessage = (socket, message) => {
  if (message.type === 'join') {
    joinRoom(socket, message.room);
    return;
  }
  if (message.type === 'ping') {
    send(socket, { type: 'pong' });
    return;
  }
  const meta = socket.meta;
  const room = meta ? rooms.get(meta.room) : null;
  if (!room) {
    send(socket, { type: 'error', message: 'Спочатку увійдіть у кімнату' });
    return;
  }
  if (message.type === 'legal') {
    send(socket, { type: 'legal', square: message.square, moves: room.game.getLegalMoves(message.square) });
    return;
  }
  const color = meta.color;
  if (color === 's' || room.players[color] !== socket) {
    send(socket, { type: 'error', message: 'Ви спостерігач' });
    return;
  }
  if (message.type === 'move') {
    const result = room.game.playMove(message.from, message.to, message.promotion);
    if (result.error) send(socket, { type: 'error', message: result.error });
    else broadcastState(room);
  } else if (message.type === 'restart') {
    room.game = new ChessGame();
    room.gameVersion += 1;
    broadcastState(room);
  }
};

const handleSocket = (socket) => {
  socket.accept();
  socket.addEventListener('message', (event) => {
    try {
      handleMessage(socket, JSON.parse(event.data));
    } catch (error) {
      send(socket, { type: 'error', message: 'Некоректне повідомлення' });
    }
  });
  socket.addEventListener('close', () => leaveRoom(socket));
  socket.addEventListener('error', () => leaveRoom(socket));
};

const html = String.raw`<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Шахи 3D</title>
  <style>
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: #10141d; color: #f5f1e8; font-family: Inter, system-ui, -apple-system, Segoe UI, sans-serif; }
    #scene { position: fixed; inset: 0; }
    canvas { display: block; }
    .panel { position: fixed; z-index: 5; background: rgba(17, 23, 34, 0.88); border: 1px solid rgba(255,255,255,0.12); border-radius: 16px; box-shadow: 0 18px 50px rgba(0,0,0,0.35); backdrop-filter: blur(14px); }
    #top { top: 16px; left: 16px; right: 16px; display: flex; align-items: center; gap: 12px; padding: 12px 14px; flex-wrap: wrap; }
    #brand { font-size: 20px; font-weight: 800; letter-spacing: -0.4px; margin-right: auto; }
    #brand span { color: #e7c77b; }
    input, button { border: 1px solid rgba(255,255,255,0.16); border-radius: 10px; padding: 9px 12px; font: inherit; color: #fff; background: rgba(255,255,255,0.08); outline: none; }
    input { width: 120px; text-transform: uppercase; letter-spacing: 2px; }
    input:focus { border-color: #e7c77b; }
    button { cursor: pointer; font-weight: 650; transition: transform 120ms ease, background 120ms ease; }
    button:hover { background: rgba(255,255,255,0.16); transform: translateY(-1px); }
    button.primary { background: #c79b45; border-color: #e7c77b; color: #17130c; }
    button.primary:hover { background: #e7c77b; }
    #side { top: 92px; left: 16px; width: 250px; padding: 16px; }
    #status { font-size: 18px; font-weight: 750; margin-bottom: 6px; }
    #meta { color: #b8c0cf; font-size: 13px; line-height: 1.5; }
    .captured { min-height: 28px; margin-top: 12px; font-size: 23px; letter-spacing: 2px; color: #e7c77b; }
    .hint { margin-top: 14px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.1); color: #9fa9ba; font-size: 12px; line-height: 1.55; }
    #toast { position: fixed; z-index: 20; left: 50%; bottom: 24px; transform: translateX(-50%); padding: 11px 16px; border-radius: 12px; background: #7f1d1d; color: #fff; opacity: 0; pointer-events: none; transition: opacity 180ms ease; box-shadow: 0 10px 30px rgba(0,0,0,0.35); }
    #toast.show { opacity: 1; }
    #promotion { position: fixed; z-index: 30; inset: 0; display: none; place-items: center; background: rgba(0,0,0,0.55); }
    #promotion.show { display: grid; }
    #promotion .dialog { width: min(360px, calc(100vw - 32px)); padding: 22px; text-align: center; }
    #promotion h2 { margin: 0 0 16px; font-size: 20px; }
    #promotion .choices { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    #promotion button { font-size: 30px; padding: 12px 4px; }
    #loading { position: fixed; z-index: 40; inset: 0; display: grid; place-items: center; background: #10141d; color: #e7c77b; font-size: 18px; }
    @media (max-width: 700px) {
      #top { gap: 8px; padding: 10px; }
      #brand { width: 100%; font-size: 18px; }
      input { width: 100px; }
      button { padding: 8px 10px; }
      #side { top: auto; bottom: 12px; left: 12px; right: 12px; width: auto; padding: 12px; }
      #side .hint { display: none; }
      .captured { margin-top: 6px; }
    }
  </style>
  <script type="importmap">
    {"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}
  </script>
</head>
<body>
  <div id="scene"></div>
  <div id="loading">Завантаження 3D-сцени…</div>
  <div id="top" class="panel">
    <div id="brand">Шахи <span>3D</span></div>
    <input id="room" maxlength="6" placeholder="КІМНАТА" autocomplete="off">
    <button id="join" class="primary">Створити / увійти</button>
    <button id="restart">Нова гра</button>
    <button id="flip">Перевернути</button>
    <button id="invite">Копіювати запрошення</button>
  </div>
  <div id="side" class="panel">
    <div id="status">Підготовка дошки</div>
    <div id="meta">Створіть кімнату або введіть код друга.</div>
    <div id="capturesWhite" class="captured"></div>
    <div id="capturesBlack" class="captured"></div>
    <div class="hint">Перетягуйте мишкою для огляду, колесо — масштаб. Клікніть фігуру, щоб побачити дозволені ходи. Взяті фігури летять з дошки.</div>
  </div>
  <div id="toast"></div>
  <div id="promotion">
    <div class="dialog panel">
      <h2>Оберіть фігуру</h2>
      <div class="choices">
        <button data-piece="q">♕</button>
        <button data-piece="r">♖</button>
        <button data-piece="b">♗</button>
        <button data-piece="n">♘</button>
      </div>
    </div>
  </div>
  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    const container = document.getElementById('scene');
    const statusElement = document.getElementById('status');
    const metaElement = document.getElementById('meta');
    const roomInput = document.getElementById('room');
    const toastElement = document.getElementById('toast');
    const promotionElement = document.getElementById('promotion');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10141d);
    scene.fog = new THREE.Fog(0x10141d, 18, 34);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
    camera.position.set(0, 9.5, 10.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 7;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 0, 0);
    const ambient = new THREE.HemisphereLight(0xdde8ff, 0x2b1d12, 1.25);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 3.2);
    keyLight.position.set(-6, 12, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x91b7ff, 0.75);
    fillLight.position.set(7, 6, -6);
    scene.add(fillLight);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x171a22, roughness: 0.92 }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.09;
    table.receiveShadow = true;
    scene.add(table);

    const woodTexture = (base, grain) => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      context.fillStyle = base;
      context.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 90; i += 1) {
        context.strokeStyle = grain;
        context.globalAlpha = 0.035 + Math.random() * 0.07;
        context.lineWidth = 1 + Math.random() * 2;
        context.beginPath();
        const y = Math.random() * 256;
        context.moveTo(0, y);
        context.bezierCurveTo(70, y + Math.random() * 12 - 6, 180, y + Math.random() * 12 - 6, 256, y);
        context.stroke();
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      return texture;
    };
    const lightWood = woodTexture('#c99c62', '#5b351d');
    const darkWood = woodTexture('#76503a', '#241309');
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);
    const boardMeshes = [];
    const squareSize = 1;
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const name = 'abcdefgh'[col] + (8 - row);
        const material = new THREE.MeshStandardMaterial({
          map: (row + col) % 2 === 0 ? lightWood : darkWood,
          roughness: 0.48,
          metalness: 0.02,
        });
        const square = new THREE.Mesh(new THREE.BoxGeometry(squareSize, 0.12, squareSize), material);
        square.position.set(col - 3.5, 0, row - 3.5);
        square.receiveShadow = true;
        square.castShadow = true;
        square.userData.square = name;
        boardGroup.add(square);
        boardMeshes.push(square);
      }
    }
    const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x2b1a12, roughness: 0.38, metalness: 0.08 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.65, 0.18, 8.65), frameMaterial);
    frame.position.y = -0.09;
    frame.receiveShadow = true;
    frame.castShadow = true;
    boardGroup.add(frame);
    const innerFrame = new THREE.Mesh(new THREE.BoxGeometry(8.18, 0.13, 8.18), new THREE.MeshStandardMaterial({ color: 0x120c09, roughness: 0.5 }));
    innerFrame.position.y = -0.015;
    innerFrame.receiveShadow = true;
    boardGroup.add(innerFrame);

    const ivory = new THREE.MeshStandardMaterial({ color: 0xf1e3c8, roughness: 0.3, metalness: 0.04 });
    const ebony = new THREE.MeshStandardMaterial({ color: 0x241b18, roughness: 0.34, metalness: 0.08 });
    const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
      const object = new THREE.Mesh(geometry, material);
      object.position.set(x, y, z);
      object.castShadow = true;
      object.receiveShadow = true;
      return object;
    };
    const lathe = (points, material) => mesh(new THREE.LatheGeometry(points.map((point) => new THREE.Vector2(point[0], point[1])), 40), material);
    const baseProfile = [[0, 0], [0.31, 0], [0.34, 0.06], [0.33, 0.11], [0.27, 0.16], [0.22, 0.2], [0.18, 0.28], [0.16, 0.42], [0.2, 0.48], [0.18, 0.52], [0, 0.52]];
    const createPieceModel = (type, color) => {
      const group = new THREE.Group();
      const material = color === 'w' ? ivory : ebony;
      group.add(lathe(baseProfile, material));
      if (type === 'p') {
        group.add(mesh(new THREE.SphereGeometry(0.18, 28, 20), material, 0, 0.65, 0));
      } else if (type === 'r') {
        group.add(mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.28, 28), material, 0, 0.62, 0));
        group.add(mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 28), material, 0, 0.82, 0));
        for (let i = 0; i < 6; i += 1) {
          const angle = i * Math.PI / 3;
          group.add(mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), material, Math.sin(angle) * 0.22, 0.94, Math.cos(angle) * 0.22));
        }
      } else if (type === 'n') {
        const body = mesh(new THREE.SphereGeometry(0.24, 28, 20), material, 0, 0.58, 0);
        body.scale.set(0.85, 1.35, 0.8);
        group.add(body);
        const neck = mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.48, 24), material, 0, 0.82, -0.06);
        neck.rotation.x = -0.35;
        group.add(neck);
        group.add(mesh(new THREE.BoxGeometry(0.24, 0.22, 0.42), material, 0, 1.02, -0.18));
        group.add(mesh(new THREE.BoxGeometry(0.2, 0.14, 0.2), material, 0, 0.96, -0.42));
        const earLeft = mesh(new THREE.ConeGeometry(0.055, 0.18, 16), material, -0.08, 1.2, -0.12);
        const earRight = earLeft.clone();
        earRight.position.x = 0.08;
        group.add(earLeft, earRight);
      } else if (type === 'b') {
        const head = mesh(new THREE.SphereGeometry(0.2, 28, 20), material, 0, 0.72, 0);
        head.scale.y = 1.25;
        group.add(head);
        group.add(mesh(new THREE.ConeGeometry(0.15, 0.28, 28), material, 0, 1.0, 0));
        group.add(mesh(new THREE.SphereGeometry(0.055, 16, 12), material, 0, 1.17, 0));
      } else if (type === 'q') {
        group.add(mesh(new THREE.CylinderGeometry(0.23, 0.17, 0.3, 28), material, 0, 0.65, 0));
        const crown = mesh(new THREE.TorusGeometry(0.22, 0.045, 12, 32), material, 0, 0.88, 0);
        crown.rotation.x = Math.PI / 2;
        group.add(crown);
        for (let i = 0; i < 8; i += 1) {
          const angle = i * Math.PI / 4;
          group.add(mesh(new THREE.SphereGeometry(0.055, 16, 12), material, Math.sin(angle) * 0.22, 0.93, Math.cos(angle) * 0.22));
        }
        group.add(mesh(new THREE.SphereGeometry(0.09, 20, 14), material, 0, 1.02, 0));
      } else if (type === 'k') {
        group.add(mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.34, 28), material, 0, 0.68, 0));
        const crown = mesh(new THREE.TorusGeometry(0.22, 0.045, 12, 32), material, 0, 0.86, 0);
        crown.rotation.x = Math.PI / 2;
        group.add(crown);
        group.add(mesh(new THREE.BoxGeometry(0.075, 0.32, 0.075), material, 0, 1.06, 0));
        group.add(mesh(new THREE.BoxGeometry(0.24, 0.075, 0.075), material, 0, 1.1, 0));
      }
      group.rotation.y = color === 'w' ? 0 : Math.PI;
      return group;
    };

    const squarePosition = (name) => {
      const col = 'abcdefgh'.indexOf(name[0]);
      const row = 8 - Number(name[1]);
      return new THREE.Vector3(col - 3.5, 0.07, row - 3.5);
    };
    const pieces = new Map();
    const animations = [];
    const highlightGroup = new THREE.Group();
    scene.add(highlightGroup);
    let currentState = null;
    let selectedSquare = null;
    let legalTargets = [];
    let playerColor = null;
    let currentRoom = null;
    let socket = null;
    let flipped = false;
    let pendingPromotion = null;
    let toastTimer = null;

    const showToast = (message) => {
      toastElement.textContent = message;
      toastElement.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastElement.classList.remove('show'), 2600);
    };
    const clearHighlights = () => {
      while (highlightGroup.children.length) highlightGroup.remove(highlightGroup.children[0]);
    };
    const addSquareOverlay = (name, color, opacity = 0.35) => {
      const overlay = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.copy(squarePosition(name));
      overlay.position.y = 0.075;
      highlightGroup.add(overlay);
    };
    const addTargetRing = (name, capture) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.31, 0.4, 40), new THREE.MeshBasicMaterial({ color: capture ? 0xff7b72 : 0x7ee2a8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(squarePosition(name));
      ring.position.y = 0.085;
      highlightGroup.add(ring);
    };
    const showHighlights = () => {
      clearHighlights();
      if (currentState && currentState.lastMove) {
        addSquareOverlay(currentState.lastMove.from, 0x6ea8fe, 0.22);
        addSquareOverlay(currentState.lastMove.to, 0x6ea8fe, 0.28);
      }
      if (selectedSquare) addSquareOverlay(selectedSquare, 0xf2c14e, 0.38);
      for (const target of legalTargets) addTargetRing(target.to, target.capture);
    };
    const animate = (object, from, to, options = {}) => {
      animations.push({
        object,
        from: from.clone(),
        to: to.clone(),
        start: performance.now(),
        duration: options.duration || 420,
        arc: options.arc === undefined ? 0.32 : options.arc,
        fly: Boolean(options.fly),
        spin: Boolean(options.spin),
        remove: Boolean(options.remove),
      });
    };
    const removePiece = (id, fly) => {
      const object = pieces.get(id);
      if (!object) return;
      pieces.delete(id);
      if (fly) {
        const start = object.position.clone();
        const direction = start.x >= 0 ? 1 : -1;
        const end = start.clone().add(new THREE.Vector3(direction * 3.8, 2.8, start.z >= 0 ? 3.2 : -3.2));
        animate(object, start, end, { duration: 900, arc: 1.5, fly: true, spin: true, remove: true });
      } else {
        scene.remove(object);
      }
    };
    const addPiece = (piece) => {
      const old = pieces.get(piece.id);
      if (old) scene.remove(old);
      const object = createPieceModel(piece.type, piece.color);
      object.position.copy(squarePosition(piece.square));
      object.userData.square = piece.square;
      object.userData.pieceId = piece.id;
      scene.add(object);
      pieces.set(piece.id, object);
      return object;
    };
    const unicode = { w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' }, b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' } };
    const updateInterface = () => {
      if (!currentState) return;
      const status = currentState.status;
      const colorName = currentState.turn === 'w' ? 'білі' : 'чорні';
      if (status.type === 'checkmate') statusElement.textContent = 'Мат — перемога ' + (status.winner === 'w' ? 'білих' : 'чорних');
      else if (status.type === 'stalemate') statusElement.textContent = 'Пат — нічия';
      else if (status.type === 'draw') statusElement.textContent = 'Нічия';
      else if (status.check) statusElement.textContent = 'Шах! Хід ' + colorName;
      else statusElement.textContent = 'Хід ' + colorName;
      const role = playerColor === 'w' ? 'Ви граєте білими' : playerColor === 'b' ? 'Ви граєте чорними' : 'Ви спостерігаєте';
      metaElement.textContent = 'Кімната ' + currentRoom + ' • ' + role + ' • Хід ' + currentState.fullmove;
      const symbols = (items) => items.map((piece) => unicode[piece.color][piece.type]).join('');
      document.getElementById('capturesWhite').textContent = symbols(currentState.captured.w);
      document.getElementById('capturesBlack').textContent = symbols(currentState.captured.b);
      showHighlights();
    };
    const syncState = (state) => {
      const newGame = !currentState || currentState.gameId !== state.gameId;
      if (newGame) {
        for (const id of [...pieces.keys()]) removePiece(id, false);
        for (const item of animations) {
          if (item.remove) scene.remove(item.object);
        }
        animations.length = 0;
      }
      const previous = newGame ? { pieces: [] } : currentState;
      const previousPieces = new Map(previous.pieces.map((piece) => [piece.id, piece]));
      const nextIds = new Set(state.pieces.map((piece) => piece.id));
      if (!newGame) {
        for (const piece of previous.pieces) {
          if (!nextIds.has(piece.id)) removePiece(piece.id, true);
        }
      }
      for (const piece of state.pieces) {
        const old = previousPieces.get(piece.id);
        let object = pieces.get(piece.id);
        if (old && old.type !== piece.type) {
          removePiece(piece.id, false);
          object = null;
        }
        if (!object) object = addPiece(piece);
        if (old && old.square !== piece.square) {
          const from = squarePosition(old.square);
          const to = squarePosition(piece.square);
          object.position.copy(from);
          animate(object, from, to);
        } else if (!old && !newGame) {
          object.position.copy(squarePosition(piece.square));
        }
        object.userData.square = piece.square;
      }
      currentState = state;
      selectedSquare = null;
      legalTargets = [];
      updateInterface();
    };
    const previewState = () => {
      const piecesList = [];
      const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
      const files = 'abcdefgh';
      for (let col = 0; col < 8; col += 1) {
        piecesList.push({ id: 'preview-b-' + col + '-back', type: back[col], color: 'b', square: files[col] + '8' });
        piecesList.push({ id: 'preview-b-' + col + '-pawn', type: 'p', color: 'b', square: files[col] + '7' });
        piecesList.push({ id: 'preview-w-' + col + '-pawn', type: 'p', color: 'w', square: files[col] + '2' });
        piecesList.push({ id: 'preview-w-' + col + '-back', type: back[col], color: 'w', square: files[col] + '1' });
      }
      syncState({ gameId: 'preview', room: '—', pieces: piecesList, turn: 'w', fullmove: 1, captured: { w: [], b: [] }, lastMove: null, status: { type: 'playing', check: false } });
      playerColor = null;
      currentRoom = '—';
      statusElement.textContent = '3D-дошка готова';
      metaElement.textContent = 'Створіть кімнату або введіть код друга.';
    };

    const connect = () => {
      if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
      const protocol = location.protocol === 'https:' ? 'wss://' : 'ws://';
      socket = new WebSocket(protocol + location.host + '/ws');
      socket.addEventListener('open', () => {
        metaElement.textContent = 'Підключено. Створіть кімнату або введіть код.';
        const requested = new URLSearchParams(location.search).get('room');
        if (requested) {
          roomInput.value = requested.toUpperCase();
          socket.send(JSON.stringify({ type: 'join', room: requested }));
        }
      });
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data);
        if (message.type === 'joined') {
          currentRoom = message.room;
          playerColor = message.color;
          roomInput.value = message.room;
          syncState(message.state);
          showToast('Кімната ' + message.room + ' • ' + (message.color === 's' ? 'спостереження' : message.color === 'w' ? 'ви білі' : 'ви чорні'));
        } else if (message.type === 'state') {
          syncState(message.state);
        } else if (message.type === 'legal') {
          if (selectedSquare === message.square) {
            legalTargets = message.moves;
            showHighlights();
          }
        } else if (message.type === 'error') {
          showToast(message.message);
        }
      });
      socket.addEventListener('close', () => {
        playerColor = null;
        metaElement.textContent = 'З’єднання перервано. Натисніть «Створити / увійти».';
      });
      socket.addEventListener('error', () => showToast('Помилка WebSocket'));
    };
    const sendMove = (from, to, promotion) => {
      if (!socket || socket.readyState !== WebSocket.OPEN) return showToast('Немає з’єднання');
      socket.send(JSON.stringify({ type: 'move', from, to, promotion }));
      selectedSquare = null;
      legalTargets = [];
      showHighlights();
    };
    const chooseSquare = (name) => {
      if (!currentRoom || currentRoom === '—' || !playerColor || playerColor === 's') return showToast('Спочатку увійдіть у кімнату як гравець');
      if (!currentState || currentState.status.type === 'checkmate' || currentState.status.type === 'stalemate' || currentState.status.type === 'draw') return;
      if (currentState.turn !== playerColor) return showToast('Зараз хід суперника');
      const piece = currentState.pieces.find((item) => item.square === name);
      if (selectedSquare && legalTargets.some((target) => target.to === name)) {
        const needsPromotion = legalTargets.some((target) => target.to === name && target.promotion);
        if (needsPromotion) {
          pendingPromotion = { from: selectedSquare, to: name };
          promotionElement.classList.add('show');
        } else {
          sendMove(selectedSquare, name);
        }
        return;
      }
      if (piece && piece.color === playerColor) {
        selectedSquare = name;
        legalTargets = [];
        showHighlights();
        socket.send(JSON.stringify({ type: 'legal', square: name }));
      } else {
        selectedSquare = null;
        legalTargets = [];
        showHighlights();
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerStart = null;
    renderer.domElement.addEventListener('pointerdown', (event) => {
      pointerStart = { x: event.clientX, y: event.clientY };
    });
    renderer.domElement.addEventListener('pointerup', (event) => {
      if (!pointerStart || Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 6) return;
      pointerStart = null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const roots = [...boardMeshes, ...pieces.values()];
      const intersections = raycaster.intersectObjects(roots, true);
      for (const intersection of intersections) {
        let object = intersection.object;
        while (object && !object.userData.square) object = object.parent;
        if (object && object.userData.square) {
          chooseSquare(object.userData.square);
          break;
        }
      }
    });

    document.getElementById('join').addEventListener('click', () => {
      connect();
      const join = () => socket.send(JSON.stringify({ type: 'join', room: roomInput.value }));
      if (socket.readyState === WebSocket.OPEN) join();
      else socket.addEventListener('open', join, { once: true });
    });
    document.getElementById('restart').addEventListener('click', () => {
      if (!currentRoom || currentRoom === '—') return showToast('Спочатку увійдіть у кімнату');
      if (!playerColor || playerColor === 's') return showToast('Лише гравці можуть перезапустити гру');
      socket.send(JSON.stringify({ type: 'restart' }));
    });
    document.getElementById('flip').addEventListener('click', () => {
      flipped = !flipped;
      camera.position.set(0, 9.5, flipped ? -10.5 : 10.5);
      controls.update();
    });
    document.getElementById('invite').addEventListener('click', async () => {
      if (!currentRoom || currentRoom === '—') return showToast('Спочатку створіть кімнату');
      const link = location.origin + '/?room=' + encodeURIComponent(currentRoom);
      try {
        await navigator.clipboard.writeText(link);
        showToast('Посилання скопійовано');
      } catch (error) {
        showToast(link);
      }
    });
    promotionElement.querySelectorAll('button').forEach((button) => {
      button.addEventListener('click', () => {
        if (pendingPromotion) sendMove(pendingPromotion.from, pendingPromotion.to, button.dataset.piece);
        pendingPromotion = null;
        promotionElement.classList.remove('show');
      });
    });
    addEventListener('resize', () => {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });

    const clock = () => performance.now();
    const render = () => {
      requestAnimationFrame(render);
      const now = clock();
      for (let i = animations.length - 1; i >= 0; i -= 1) {
        const item = animations[i];
        const t = Math.min(1, (now - item.start) / item.duration);
        const eased = t * t * (3 - 2 * t);
        item.object.position.lerpVectors(item.from, item.to, eased);
        item.object.position.y += Math.sin(Math.PI * t) * item.arc;
        if (item.spin) {
          item.object.rotation.y += 0.18;
          item.object.rotation.z = Math.sin(t * Math.PI * 3) * 0.7;
        }
        if (item.fly) item.object.scale.setScalar(Math.max(0.01, 1 - Math.max(0, t - 0.65) / 0.35));
        if (t >= 1) {
          if (item.remove) scene.remove(item.object);
          animations.splice(i, 1);
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    previewState();
    document.getElementById('loading').remove();
    render();
    connect();
  </script>
</body>
</html>`;

export default {
  handleSocket,
  html,
  rooms,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/ws' && request.headers.get('Upgrade') === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      handleSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
    }
    if (url.pathname === '/health') {
      return Response.json({ ok: true, rooms: rooms.size });
    }
    return new Response('Not found', { status: 404 });
  },
};
