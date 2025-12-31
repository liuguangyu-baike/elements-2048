
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createRoot } from 'react-dom/client';

/**
 * CONFIG & CONSTANTS
 */
const CONFIG = {
    gridSize: 4,
    initialTilesCount: 2,
    spawnProbabilityP: 0.5,
    reactionTable: {
        'N|P': '1-1',       // H-2
        '1-1|N': '1-2',     // H-3
        '1-1|P': '2-1',     // He-3
        '1-2|P': '2-2',     // He-4
        '2-1|N': '2-2',     // He-4
        '2-2|2-2': '4-4',   // Be-8
        '2-2|4-4': '6-6',   // C-12
        '2-2|6-6': '8-8',   // O-16
        '2-2|8-8': '10-10', // Ne-20
        '10-10|2-2': '12-12', // Mg-24
        '12-12|2-2': '14-14', // Si-28
        '14-14|2-2': '16-16', // S-32
        '16-16|2-2': '18-18', // Ar-36
        '18-18|2-2': '20-20', // Ca-40
        '2-2|20-20': '22-22', // Ti-44
        '2-2|22-22': '24-24', // Cr-48
        '2-2|24-24': '26-26', // Fe-52
    } as Record<string, string>
};

const SYMBOLS: Record<number, string> = {
    0: 'n', 1: 'H', 2: 'He', 3: 'Li', 4: 'Be', 5: 'B', 6: 'C', 7: 'N', 8: 'O', 9: 'F', 
    10: 'Ne', 11: 'Na', 12: 'Mg', 13: 'Al', 14: 'Si', 15: 'P', 16: 'S', 17: 'Cl', 
    18: 'Ar', 19: 'K', 20: 'Ca', 21: 'Sc', 22: 'Ti', 23: 'V', 24: 'Cr', 25: 'Mn', 26: 'Fe'
};

interface TileData {
    id: number;
    key: string;
    x: number;
    y: number;
    isNew?: boolean;
    isMerged?: boolean; 
    hasMergedThisTurn?: boolean;
}

interface ReactionLog {
    id: number;
    text: React.ReactNode;
}

function parseKey(key: string) {
    if (key === 'P') return { p: 1, n: 0, symbol: 'p' };
    if (key === 'N') return { p: 0, n: 1, symbol: 'n' };
    const parts = key.split('-');
    const z = parseInt(parts[0]);
    const n = parseInt(parts[1]);
    return { p: z, n, symbol: SYMBOLS[z] || '??' };
}

function getSortedKey(keyA: string, keyB: string): string {
    return [keyA, keyB].sort().join('|');
}

/**
 * Display Helpers for Nuclear Equations
 */
function getDisplayNode(key: string) {
    const { p, n, symbol } = parseKey(key);
    if (key === 'P') return <span>p</span>;
    if (key === 'N') return <span>n</span>;
    return <span><sup>{p + n}</sup>{symbol}</span>;
}

/**
 * PARTICLE SYSTEM
 */
let particles: any[] = [];
function spawnBurst(x: number, y: number, color: string, count: number = 20, gravity: number = 0) {
    for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const speed = Math.random() * 5 + 1.5;
        particles.push({
            x, y,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            gravity: gravity,
            life: 1.0,
            color,
            size: Math.random() * 4 + 1
        });
    }
}

const ParticleManager = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const update = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            particles = particles.filter(p => p.life > 0);
            particles.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                if (p.gravity) p.vy += p.gravity;
                p.life -= 0.015;
                ctx.globalAlpha = Math.max(0, p.life);
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fill();
            });
            requestAnimationFrame(update);
        };
        const handle = requestAnimationFrame(update);
        return () => cancelAnimationFrame(handle);
    }, []);

    return <canvas ref={canvasRef} style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 999 }} />;
};

/**
 * GAME COMPONENT
 */
const Nucleo2048 = () => {
    const [tiles, setTiles] = useState<TileData[]>([]);
    const [isGameOver, setIsGameOver] = useState(false);
    const [isWin, setIsWin] = useState(false);
    const [time, setTime] = useState(0);
    const [latestReaction, setLatestReaction] = useState<ReactionLog | null>(null);
    
    const nextId = useRef(100);
    const moveLock = useRef(false);
    const gridRef = useRef<HTMLDivElement>(null);

    const reset = useCallback(() => {
        nextId.current = 100;
        setIsGameOver(false);
        setIsWin(false);
        setTime(0);
        setLatestReaction(null);
        
        const initial: TileData[] = [];
        const cells = Array.from({ length: 16 }, (_, i) => i);
        for (let i = 0; i < CONFIG.initialTilesCount; i++) {
            const idx = Math.floor(Math.random() * cells.length);
            const pos = cells.splice(idx, 1)[0];
            initial.push({
                id: nextId.current++,
                key: Math.random() < CONFIG.spawnProbabilityP ? 'P' : 'N',
                x: pos % 4,
                y: Math.floor(pos / 4),
                isNew: true
            });
        }
        setTiles(initial);
    }, []);

    useEffect(() => {
        reset();
        (window as any).resetGame = reset;
    }, [reset]);

    useEffect(() => {
        if (isGameOver || isWin) return;
        const interval = setInterval(() => setTime(t => t + 1), 1000);
        return () => clearInterval(interval);
    }, [isGameOver, isWin]);

    // Victory Confetti Effect
    useEffect(() => {
        if (!isWin) return;
        const colors = ['#00ffff', '#ff00ff', '#ffff00', '#ffffff', '#ff4444'];
        const interval = setInterval(() => {
            const side = Math.random() > 0.5 ? 0 : window.innerWidth;
            spawnBurst(side, Math.random() * window.innerHeight * 0.5, colors[Math.floor(Math.random() * colors.length)], 10, 0.1);
            spawnBurst(Math.random() * window.innerWidth, -10, colors[Math.floor(Math.random() * colors.length)], 5, 0.05);
        }, 200);
        return () => clearInterval(interval);
    }, [isWin]);

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    const handleMove = useCallback((direction: 'up' | 'down' | 'left' | 'right') => {
        if (moveLock.current || isGameOver || isWin) return;
        moveLock.current = true;

        const vectors = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
        const vector = (vectors as any)[direction];
        
        let moved = false;
        let won = false;
        let turnReaction: ReactionLog | null = null;
        
        let currentTiles = tiles.map(t => ({ ...t, isMerged: false, isNew: false, hasMergedThisTurn: false }));
        
        const getTileAt = (x: number, y: number) => currentTiles.find(t => t.x === x && t.y === y && !t.isMerged);

        const xOrder = [0, 1, 2, 3];
        const yOrder = [0, 1, 2, 3];
        if (vector.x === 1) xOrder.reverse();
        if (vector.y === 1) yOrder.reverse();

        yOrder.forEach(y => {
            xOrder.forEach(x => {
                const current = getTileAt(x, y);
                if (!current) return;

                let cx = x, cy = y;
                while (true) {
                    const nx = cx + vector.x, ny = cy + vector.y;
                    if (nx < 0 || nx >= 4 || ny < 0 || ny >= 4) break;

                    const target = getTileAt(nx, ny);
                    if (target) {
                        const reactionKey = getSortedKey(current.key, target.key);
                        const product = (CONFIG.reactionTable as any)[reactionKey];
                        
                        if (product && !target.hasMergedThisTurn) {
                            const logText = (
                                <div className="equation-line">
                                    {getDisplayNode(current.key)} + {getDisplayNode(target.key)} → {getDisplayNode(product)}
                                </div>
                            );
                            turnReaction = { id: nextId.current + Math.random(), text: logText };

                            current.x = nx;
                            current.y = ny;
                            current.isMerged = true; 
                            
                            target.key = product;
                            target.hasMergedThisTurn = true; 
                            target.id = nextId.current++; 
                            
                            moved = true;
                            
                            if (gridRef.current) {
                                const rect = gridRef.current.getBoundingClientRect();
                                const px = rect.left + (nx + 0.5) * (rect.width / 4);
                                const py = rect.top + (ny + 0.5) * (rect.height / 4);
                                spawnBurst(px, py, '#00ffff');
                            }

                            if (parseKey(product).p === 26) won = true;
                        }
                        break;
                    } else {
                        cx = nx;
                        cy = ny;
                        moved = true;
                    }
                }
                current.x = cx;
                current.y = cy;
            });
        });

        if (moved) {
            let finalTiles = currentTiles.filter(t => !t.isMerged);

            const occupied = new Set(finalTiles.map(t => `${t.x},${t.y}`));
            const empties = [];
            for (let i = 0; i < 16; i++) {
                const tx = i % 4, ty = Math.floor(i / 4);
                if (!occupied.has(`${tx},${ty}`)) empties.push({ tx, ty });
            }
            if (empties.length > 0) {
                const { tx, ty } = empties[Math.floor(Math.random() * empties.length)];
                finalTiles.push({
                    id: nextId.current++,
                    key: Math.random() < CONFIG.spawnProbabilityP ? 'P' : 'N',
                    x: tx, y: ty, isNew: true
                });
            }

            if (turnReaction) setLatestReaction(turnReaction);

            setTiles(finalTiles);
            if (won) {
                setIsWin(true);
                spawnBurst(window.innerWidth/2, window.innerHeight/2, '#ffffff', 100);
            }

            const checkGameOver = (currentTiles: TileData[]) => {
                if (currentTiles.length < 16) return false;
                const grid = Array(4).fill(null).map(() => Array(4).fill(null));
                currentTiles.forEach(t => { grid[t.y][t.x] = t; });
                for (let r = 0; r < 4; r++) {
                    for (let c = 0; c < 4; c++) {
                        const t = grid[r][c];
                        const neighbors = [[r+1,c],[r-1,c],[r,c+1],[r,c-1]];
                        for (const [nr, nc] of neighbors) {
                            if (nr >= 0 && nr < 4 && nc >= 0 && nc < 4) {
                                const nt = grid[nr][nc];
                                if (nt && CONFIG.reactionTable[getSortedKey(t.key, nt.key)]) return false;
                            }
                        }
                    }
                }
                return true;
            };
            if (!won && checkGameOver(finalTiles)) setIsGameOver(true);
        }

        setTimeout(() => { moveLock.current = false; }, 160);
    }, [tiles, isGameOver, isWin]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (['ArrowUp', 'w', 'W'].includes(e.key)) handleMove('up');
            if (['ArrowDown', 's', 'S'].includes(e.key)) handleMove('down');
            if (['ArrowLeft', 'a', 'A'].includes(e.key)) handleMove('left');
            if (['ArrowRight', 'd', 'D'].includes(e.key)) handleMove('right');
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleMove]);

    return (
        <div className="game-container">
            <div className="header">
                <div>
                    <h1 className="text-2xl font-bold tracking-widest text-cyan-400">NUCLEO 2048</h1>
                    <p className="text-xs text-gray-400 mt-1">Goal: Synthesize Iron (Fe)</p>
                </div>
                <div className="timer-box">{formatTime(time)}</div>
            </div>

            <div className="reaction-hud">
                <div className="log-container">
                    {latestReaction && (
                        <div key={latestReaction.id} className="log-entry">
                            {latestReaction.text}
                        </div>
                    )}
                </div>
            </div>

            <div className="grid-container" ref={gridRef}>
                {Array.from({ length: 16 }).map((_, i) => <div key={i} className="grid-cell" />)}
                <div className="tile-container">
                    {tiles.map(tile => {
                        const { p, n, symbol } = parseKey(tile.key);
                        let cls = `tile tile-${tile.key}`;
                        if (tile.isNew) cls += ' appearing';
                        if (tile.hasMergedThisTurn) cls += ' pop';

                        let innerCls = "tile-content";
                        if (p >= 3) innerCls += ' tile-heavy';
                        if (p === 26) innerCls += ' tile-Fe';
                        if (tile.key === 'P') innerCls += ' tile-P';
                        if (tile.key === 'N') innerCls += ' tile-N';
                        if (p === 1 && tile.key !== 'P') innerCls += ' tile-Z1';
                        if (p === 2) innerCls += ' tile-Z2';

                        return (
                            <div
                                key={tile.id}
                                className={cls}
                                style={{ transform: `translate(${tile.x * 100}%, ${tile.y * 100}%)` }}
                            >
                                <div className={innerCls}>
                                    <div className="symbol">{symbol}</div>
                                    <div className="stats">p:{p} n:{n}</div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="flex justify-between items-center mt-4">
                <button className="btn py-2 px-6" onClick={reset}>Restart</button>
                <div className="instruction">WASD / Arrows to fuse</div>
            </div>

            {(isGameOver || isWin) && (
                <div className={`overlay active ${isWin ? 'win-overlay' : ''}`}>
                    {isWin ? (
                      <div className="win-content">
                        <h2 className="victory-iron">IRON</h2>
                        <div className="victory-subtitle">CORE SYNTHESIZED</div>
                        <p className="text-cyan-400 text-2xl font-mono my-4">Time: {formatTime(time)}</p>
                        <button className="btn huge-btn" onClick={reset}>Forged Anew</button>
                      </div>
                    ) : (
                      <>
                        <h2 className="text-5xl font-bold mb-4 text-red-500">BLACK HOLE</h2>
                        <p className="text-xl text-gray-300 mb-6">The star collapsed too soon.</p>
                        <div className="text-cyan-400 text-2xl font-mono mb-8">Time: {formatTime(time)}</div>
                        <button className="btn" onClick={reset}>Forged Anew</button>
                      </>
                    )}
                </div>
            )}
            <ParticleManager />
        </div>
    );
};

const Starfield = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        let w = canvas.width = window.innerWidth;
        let h = canvas.height = window.innerHeight;
        const stars = Array.from({ length: 120 }, () => ({ x: Math.random() * w, y: Math.random() * h, s: Math.random() * 2, o: Math.random() }));
        const draw = () => {
            ctx.fillStyle = '#050508';
            ctx.fillRect(0, 0, w, h);
            stars.forEach(s => {
                s.o += 0.015;
                ctx.fillStyle = `rgba(255, 255, 255, ${0.1 + Math.abs(Math.sin(s.o)) * 0.7})`;
                ctx.beginPath(); ctx.arc(s.x, s.y, s.s, 0, Math.PI * 2); ctx.fill();
            });
            requestAnimationFrame(draw);
        };
        const handle = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(handle);
    }, []);
    return <canvas ref={canvasRef} style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: -1 }} />;
};

const root = createRoot(document.getElementById('root')!);
root.render(<><Starfield /><Nucleo2048 /></>);
