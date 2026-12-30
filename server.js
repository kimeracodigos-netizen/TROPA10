const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

const rooms = new Map();

function roomCode(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

function roomPlayers(code) {
    if (!rooms.has(code)) rooms.set(code, new Map());
    return rooms.get(code);
}

app.get('/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
});

io.on('connection', socket => {
    socket.on('join-room', (requestedCode, ack) => {
        const code = roomCode(requestedCode);
        if (!code) {
            if (typeof ack === 'function') ack({ ok: false, error: 'Código inválido' });
            return;
        }

        if (socket.data.room && socket.data.room !== code) {
            socket.leave(socket.data.room);
        }

        socket.data.room = code;
        socket.join(code);
        const players = roomPlayers(code);
        const state = {};
        players.forEach((player, id) => {
            state[id] = player;
        });
        socket.emit('room-state', state);
        if (typeof ack === 'function') ack({ ok: true, code });
    });

    socket.on('player-state', state => {
        const code = socket.data.room;
        if (!code || !state || typeof state !== 'object') return;
        const players = roomPlayers(code);
        const cleanState = {
            id: socket.id,
            x: Number(state.x) || 0,
            y: Number(state.y) || 0,
            z: Number(state.z) || 0,
            yaw: Number(state.yaw) || 0,
            hero: String(state.hero || 'kuro').slice(0, 24)
        };
        players.set(socket.id, cleanState);
        socket.to(code).emit('player-state', cleanState);
    });

    socket.on('leave-room', () => {
        const code = socket.data.room;
        if (!code) return;
        socket.leave(code);
        const players = rooms.get(code);
        if (players) {
            players.delete(socket.id);
            if (players.size === 0) rooms.delete(code);
        }
        socket.to(code).emit('player-left', socket.id);
        socket.data.room = null;
    });

    socket.on('disconnect', () => {
        const code = socket.data.room;
        if (!code) return;
        const players = rooms.get(code);
        if (players) {
            players.delete(socket.id);
            if (players.size === 0) rooms.delete(code);
        }
        socket.to(code).emit('player-left', socket.id);
    });
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => {
    console.log(`TROPA10 multiplayer server listening on ${port}`);
});
