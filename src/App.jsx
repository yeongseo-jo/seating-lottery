import { useState, useEffect, useRef, useCallback } from "react";
import { initializeApp } from "firebase/app";
import { getDatabase, ref, set, onValue } from "firebase/database";

// ─────────────────────────────────────────────
// Firebase 설정 — 본인의 값으로 교체하세요
// ─────────────────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyAmZrV4OnbYxmkC8HiqolPHcXKHVoxs444",
  authDomain:        "seating-lottery-dpre.firebaseapp.com",
  databaseURL:       "https://seating-lottery-dpre-default-rtdb.firebaseio.com",
  projectId:         "seating-lottery-dpre",
  storageBucket:     "seating-lottery-dpre.firebasestorage.app",
  messagingSenderId: "680754375350",
  appId:             "1:680754375350:web:e33d9a7f166dd7a0f85417",
};

const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);
const DB_PATH = "seating-v1";

// ─────────────────────────────────────────────
// 데이터
// ─────────────────────────────────────────────
const LEADERS = ["정윤","두환","서연","길수","동관","지원","영균","지훈"];
const MEMBERS = ["민주","해원","정환","보경","태명","이영","우석","제현","주경","찬희","창희","현진","후조","지혜","원희","해민","조영","민태","새한","정현","호현","지우","승하"];

// ─────────────────────────────────────────────
// 레이아웃
// ─────────────────────────────────────────────
const TW = 100; const TH = 60; const CR = 15;
const LX = 150; const LYS = [100,230,360,490,620];
const RX = 450; const RYS = [160,380,600];

function makeSeat(id, dx, dy, dir) { return { id, dx, dy, dir }; }

const TABLES = [
  ...LYS.map((y, i) => {
    const id = String.fromCharCode(65 + i);
    return { id, label: id, x: LX, y, w: TW, h: TH, seats: [
      makeSeat(`${id}1`, -(TW/2+CR+6), -18, 90),
      makeSeat(`${id}2`, -(TW/2+CR+6),  18, 90),
      makeSeat(`${id}3`,  (TW/2+CR+6), -18, 270),
      makeSeat(`${id}4`,  (TW/2+CR+6),  18, 270),
    ]};
  }),
  ...RYS.map((y, i) => {
    const id = String.fromCharCode(70 + i);
    return { id, label: id, x: RX, y, w: TW, h: TH, seats: [
      makeSeat(`${id}1`, -20, -(TH/2+CR+6), 180),
      makeSeat(`${id}2`,  20, -(TH/2+CR+6), 180),
      makeSeat(`${id}3`, -20,  (TH/2+CR+6), 0),
      makeSeat(`${id}4`,  20,  (TH/2+CR+6), 0),
    ]};
  }),
];

const ALL_SEATS = TABLES.flatMap(t =>
  t.seats.map(s => ({ ...s, tableId: t.id, cx: t.x + s.dx, cy: t.y + s.dy }))
);

function emptyAssigned() {
  const obj = {};
  ALL_SEATS.forEach(s => { obj[s.id] = null; });
  return obj;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length-1; i > 0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}

function svgToScreen(svgEl, svgX, svgY) {
  const pt = svgEl.createSVGPoint();
  pt.x = svgX; pt.y = svgY;
  const m = pt.matrixTransform(svgEl.getScreenCTM());
  return { x: m.x, y: m.y };
}

// ─────────────────────────────────────────────
// Midnight Frosted 팔레트
// ─────────────────────────────────────────────
const C = {
  bg:           "#0A0A0F",
  bgGrad:       "linear-gradient(160deg, #0D0D18 0%, #0A0A0F 50%, #080810 100%)",
  glass:        "rgba(255,255,255,0.055)",
  glassBorder:  "rgba(255,255,255,0.10)",
  glassShadow:  "rgba(0,0,0,0.45)",

  // 맵 배경 — 딥 네이비
  mapBg:        "#0C0C1A",
  mapGrid:      "rgba(94,92,230,0.07)",
  mapBorder:    "rgba(94,92,230,0.25)",

  // 테이블
  tableBody:    "rgba(30,28,70,0.90)",
  tableBorder:  "rgba(94,92,230,0.55)",
  tableGlow:    "rgba(94,92,230,0.35)",
  tableLabel:   "rgba(255,255,255,0.55)",

  // 의자
  seatEmpty:    "rgba(255,255,255,0.07)",
  seatEmptyBrd: "rgba(255,255,255,0.14)",
  leaderFill:   "#5E5CE6",
  leaderBrd:    "#8C8AF5",
  leaderGlow:   "rgba(94,92,230,0.6)",
  memberFill:   "#2DD4BF",
  memberBrd:    "#5EEAD4",
  memberGlow:   "rgba(45,212,191,0.5)",

  // 텍스트
  title:        "#FFFFFF",
  sub:          "rgba(255,255,255,0.38)",
  chipLeader:   "#FFFFFF",
  chipMember:   "#00201C",

  // 포인트
  purple:       "#5E5CE6",
  mint:         "#2DD4BF",
  purpleDim:    "rgba(94,92,230,0.18)",
  mintDim:      "rgba(45,212,191,0.15)",
};

// ─────────────────────────────────────────────
// Chair — frosted
// ─────────────────────────────────────────────
function Chair({ seat, name, isLeader }) {
  const { cx, cy, dir } = seat;
  const taken = !!name;
  const fill   = taken ? (isLeader ? C.leaderFill   : C.memberFill)   : C.seatEmpty;
  const stroke = taken ? (isLeader ? C.leaderBrd    : C.memberBrd)    : C.seatEmptyBrd;
  const glowId = taken ? (isLeader ? "glowPurple"   : "glowMint")    : null;

  return (
    <g transform={`translate(${cx},${cy}) rotate(${dir})`}>
      {/* 등받이 */}
      <rect x={-CR+3} y={CR-3} width={(CR-3)*2} height={6} rx={3}
        fill={fill} stroke={stroke} strokeWidth={1}
        filter={glowId ? `url(#${glowId})` : undefined}
      />
      {/* 좌석 */}
      <rect x={-CR} y={-CR} width={CR*2} height={CR*2} rx={5}
        fill={fill} stroke={stroke} strokeWidth={1.5}
        filter={glowId ? `url(#${glowId})` : undefined}
      />
      {taken && (
        <text
          transform={`rotate(${-dir})`}
          textAnchor="middle" dominantBaseline="middle"
          fontSize={name.length > 3 ? 6.5 : 8}
          fontWeight="800"
          fill={isLeader ? C.chipLeader : C.chipMember}
          style={{ pointerEvents:"none", userSelect:"none" }}
          fontFamily="-apple-system, 'SF Pro Display', sans-serif"
        >
          {name}
        </text>
      )}
    </g>
  );
}

// ─────────────────────────────────────────────
// Table — frosted glass card
// ─────────────────────────────────────────────
function RestaurantTable({ table, assigned }) {
  const { x, y, w, h, label, seats } = table;
  const rx = 10;
  return (
    <g>
      {/* 글로우 후광 */}
      <rect x={x-w/2-6} y={y-h/2-6} width={w+12} height={h+12} rx={rx+6}
        fill="none" stroke={C.tableGlow} strokeWidth={8} opacity={0.4}
        filter="url(#glowPurpleSoft)"
      />
      {/* 유리 몸체 */}
      <rect x={x-w/2} y={y-h/2} width={w} height={h} rx={rx}
        fill={C.tableBody} stroke={C.tableBorder} strokeWidth={1.5}
      />
      {/* 하이라이트 (유리 반사) */}
      <rect x={x-w/2+2} y={y-h/2+2} width={w-4} height={h/2-4} rx={rx-2}
        fill="rgba(255,255,255,0.04)"
      />
      {/* 라벨 */}
      <text x={x} y={y+1} textAnchor="middle" dominantBaseline="middle"
        fontSize={12} fontWeight="700" fill={C.tableLabel}
        fontFamily="-apple-system, 'SF Pro Display', sans-serif"
        style={{ pointerEvents:"none", userSelect:"none" }}
        letterSpacing="1"
      >{label}</text>

      {seats.map(seat => {
        const name = assigned[seat.id];
        const isLeader = LEADERS.includes(name);
        return (
          <Chair key={seat.id}
            seat={{ ...seat, cx: x + seat.dx, cy: y + seat.dy }}
            name={name} isLeader={isLeader}
          />
        );
      })}
    </g>
  );
}

// ─────────────────────────────────────────────
// FloatingChip — 날아가는 이름 태그
// ─────────────────────────────────────────────
function FloatingChip({ name, isLeader, startX, startY, endX, endY, delay }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.left  = startX + "px";
    el.style.top   = startY + "px";
    el.style.opacity = "1";
    el.style.transform = "scale(1)";
    const t1 = setTimeout(() => {
      el.style.transition = [
        `left 0.6s cubic-bezier(0.22,1,0.36,1) ${delay}s`,
        `top 0.6s cubic-bezier(0.22,1,0.36,1) ${delay}s`,
        `opacity 0.15s ease ${delay + 0.48}s`,
        `transform 0.6s ease ${delay}s`,
      ].join(", ");
      el.style.left  = endX + "px";
      el.style.top   = endY + "px";
      el.style.opacity = "0";
      el.style.transform = "scale(0.6)";
    }, 30);
    return () => clearTimeout(t1);
  }, []);

  return (
    <div ref={ref} style={{
      position: "fixed",
      zIndex: 9999,
      pointerEvents: "none",
      padding: "4px 11px",
      borderRadius: 20,
      background: isLeader
        ? "linear-gradient(135deg, #5E5CE6, #8C8AF5)"
        : "linear-gradient(135deg, #2DD4BF, #5EEAD4)",
      color: isLeader ? "#fff" : "#00201C",
      fontSize: 12,
      fontWeight: 800,
      fontFamily: "-apple-system, 'SF Pro Display', sans-serif",
      boxShadow: isLeader
        ? "0 0 16px rgba(94,92,230,0.7), 0 2px 8px rgba(0,0,0,0.4)"
        : "0 0 16px rgba(45,212,191,0.7), 0 2px 8px rgba(0,0,0,0.4)",
      whiteSpace: "nowrap",
      willChange: "left, top, opacity, transform",
      letterSpacing: 0.3,
    }}>
      {name}
    </div>
  );
}

// ─────────────────────────────────────────────
// RosterPanel — 명단 현황 (접을 수 있는 frosted 패널)
// ─────────────────────────────────────────────
function RosterPanel({ assigned }) {
  const [open, setOpen] = useState(false);
  const assignedValues = Object.values(assigned);

  const leaderStatus = LEADERS.map(name => ({
    name,
    seat: Object.keys(assigned).find(k => assigned[k] === name) || null,
  }));
  const memberStatus = MEMBERS.map(name => ({
    name,
    seat: Object.keys(assigned).find(k => assigned[k] === name) || null,
  }));

  const leaderDone = leaderStatus.filter(l => l.seat).length;
  const memberDone = memberStatus.filter(m => m.seat).length;

  return (
    <div style={{ marginBottom: 14 }}>
      {/* 토글 헤더 */}
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "13px 16px",
          borderRadius: open ? "16px 16px 0 0" : 16,
          border: open
            ? "1px solid rgba(245,166,35,0.55)"
            : "1px solid rgba(245,166,35,0.38)",
          background: open
            ? "linear-gradient(135deg, rgba(245,166,35,0.22) 0%, rgba(245,130,10,0.12) 100%)"
            : "linear-gradient(135deg, rgba(245,166,35,0.16) 0%, rgba(245,130,10,0.08) 100%)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          boxShadow: open
            ? "0 0 0 1px rgba(245,166,35,0.15), 0 4px 24px rgba(245,166,35,0.18)"
            : "0 0 0 1px rgba(245,166,35,0.08), 0 2px 16px rgba(245,166,35,0.10)",
          cursor: "pointer",
          fontFamily: "inherit",
          transition: "all 0.22s ease",
        }}
      >
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <div>
            <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
              <span style={{ fontSize:14, color:"#FFD580", fontWeight:700, letterSpacing:-0.2 }}>
                참석자 명단
              </span>
              <span style={{
                padding:"1px 7px", borderRadius:20, fontSize:10, fontWeight:700,
                background:"rgba(94,92,230,0.25)", color:"#A8A6FF",
                border:"1px solid rgba(94,92,230,0.4)",
              }}>👑 {leaderDone}/{LEADERS.length}</span>
              <span style={{
                padding:"1px 7px", borderRadius:20, fontSize:10, fontWeight:700,
                background:"rgba(45,212,191,0.18)", color:"#7FEEE5",
                border:"1px solid rgba(45,212,191,0.35)",
              }}>★ {memberDone}/{MEMBERS.length}</span>
            </div>
          </div>
        </div>
        <div style={{
          width: 28, height: 28, borderRadius: 8,
          background: "rgba(245,166,35,0.15)",
          border: "1px solid rgba(245,166,35,0.3)",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "#F5A623",
          fontSize: 22,
          transform: open ? "rotate(180deg)" : "none",
          transition: "transform 0.22s ease",
          flexShrink: 0,
        }}>▾</div>
      </button>

      {/* 패널 본문 */}
      {open && (
        <div style={{
          padding: "12px 14px 14px",
          borderRadius: "0 0 16px 16px",
          border: "1px solid rgba(245,166,35,0.55)",
          borderTop: "none",
          background: "rgba(255,255,255,0.025)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
        }}>
          {/* 테이블장 */}
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize:10, fontWeight:700, color:C.purple, letterSpacing:1.5, textTransform:"uppercase", marginBottom:7, opacity:0.8 }}>
              👑 테이블장
            </div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
              {leaderStatus.map(({ name, seat }) => (
                <div key={name} style={{
                  padding: "4px 10px",
                  borderRadius: 20,
                  fontSize: 12,
                  fontWeight: 700,
                  background: seat
                    ? "linear-gradient(135deg, rgba(94,92,230,0.35), rgba(94,92,230,0.2))"
                    : "rgba(255,255,255,0.05)",
                  border: `1px solid ${seat ? "rgba(94,92,230,0.5)" : "rgba(255,255,255,0.08)"}`,
                  color: seat ? "#C8C6FF" : "rgba(255,255,255,0.3)",
                  display: "flex", alignItems: "center", gap: 5,
                  transition: "all 0.3s",
                }}>
                  {name}
                  {seat && (
                    <span style={{ fontSize:9, opacity:0.6, fontWeight:500 }}>{seat}</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 구분선 */}
          <div style={{ height:1, background:"rgba(255,255,255,0.06)", margin:"10px 0" }}/>

          {/* 일반 참석자 */}
          <div>
            <div style={{ fontSize:10, fontWeight:700, color:C.mint, letterSpacing:1.5, textTransform:"uppercase", marginBottom:7, opacity:0.8 }}>
              ★ 일반 참석자
            </div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
              {memberStatus.map(({ name, seat }) => (
                <div key={name} style={{
                  padding: "4px 10px",
                  borderRadius: 20,
                  fontSize: 12,
                  fontWeight: 700,
                  background: seat
                    ? "linear-gradient(135deg, rgba(45,212,191,0.25), rgba(45,212,191,0.12))"
                    : "rgba(255,255,255,0.05)",
                  border: `1px solid ${seat ? "rgba(45,212,191,0.4)" : "rgba(255,255,255,0.08)"}`,
                  color: seat ? "#9FECE4" : "rgba(255,255,255,0.25)",
                  display: "flex", alignItems: "center", gap: 5,
                  transition: "all 0.3s",
                }}>
                  {name}
                  {seat && (
                    <span style={{ fontSize:9, opacity:0.6, fontWeight:500 }}>{seat}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// GlassButton
// ─────────────────────────────────────────────
function GlassButton({ children, onClick, disabled, accent, btnRef }) {
  const isPurple = accent === "purple";
  return (
    <button
      ref={btnRef}
      onClick={onClick}
      disabled={disabled}
      style={{
        flex: 1,
        padding: "16px 12px",
        borderRadius: 18,
        border: `1px solid ${disabled ? "rgba(255,255,255,0.06)" : (isPurple ? "rgba(94,92,230,0.5)" : "rgba(45,212,191,0.4)")}`,
        background: disabled
          ? "rgba(255,255,255,0.04)"
          : isPurple
            ? "linear-gradient(145deg, rgba(94,92,230,0.22) 0%, rgba(94,92,230,0.10) 100%)"
            : "linear-gradient(145deg, rgba(45,212,191,0.18) 0%, rgba(45,212,191,0.08) 100%)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        color: disabled ? "rgba(255,255,255,0.2)" : "#fff",
        fontWeight: 700,
        fontSize: 14,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "all 0.2s ease",
        boxShadow: disabled ? "none"
          : isPurple
            ? "0 4px 24px rgba(94,92,230,0.25), inset 0 1px 0 rgba(255,255,255,0.08)"
            : "0 4px 24px rgba(45,212,191,0.2), inset 0 1px 0 rgba(255,255,255,0.08)",
        fontFamily: "-apple-system, 'SF Pro Display', sans-serif",
        letterSpacing: 0.2,
        textAlign: "center",
        lineHeight: 1.4,
      }}
    >
      {children}
    </button>
  );
}

// ─────────────────────────────────────────────
// 메인
// ─────────────────────────────────────────────
export default function App() {
  const [assigned, setAssigned] = useState(emptyAssigned);
  const [chips, setChips]       = useState([]);
  const [phase, setPhase]       = useState("idle");
  const [locked, setLocked]     = useState(true);   // 비밀번호 잠금 여부
  const [modal, setModal]       = useState(null);    // null | "unlock" | "confirm"
  const [pwInput, setPwInput]   = useState("");
  const [pwError, setPwError]   = useState(false);
  const pendingDraw              = useRef(null);      // 비번 확인 후 실행할 draw
  const svgRef       = useRef();
  const leaderBtnRef = useRef();
  const memberBtnRef = useRef();

  useEffect(() => {
    // Firebase 실시간 리스너 — 누군가 바꾸면 즉시 모든 기기에 반영
    const dbRef = ref(db, DB_PATH);
    const unsub = onValue(dbRef, (snapshot) => {
      const data = snapshot.val();
      if (data) setAssigned(data);
    });
    return () => unsub();
  }, []);

  const persist = useCallback(async (a) => {
    try { await set(ref(db, DB_PATH), a); } catch (e) { console.error(e); }
  }, []);

  const runDraw = useCallback((isLeader) => {
    if (phase !== "idle") return;
    if (!locked) {
      // 잠금 해제 상태(텍스트 멈춤) = 진짜 최종 확정 모드 → 비밀번호 필요
      pendingDraw.current = isLeader;
      setModal("confirm");
      setPwInput("");
      setPwError(false);
      return;
    }
    // 잠금 상태(텍스트 흐름) = 연습게임 → 자유롭게 실행
    doExecuteDraw(isLeader);
  }, [phase, locked]);

  const doExecuteDraw = useCallback((isLeader) => {
    if (phase !== "idle") return;
    const btnRef = isLeader ? leaderBtnRef : memberBtnRef;
    const list   = isLeader ? LEADERS : MEMBERS;

    const base = { ...assigned };
    Object.keys(base).forEach(k => { if (list.includes(base[k])) base[k] = null; });

    let resultMap = {};

    if (isLeader) {
      const shuffledLeaders = shuffle(LEADERS);
      const shuffledTables  = shuffle(TABLES);
      shuffledTables.forEach((table, ti) => {
        const leader    = shuffledLeaders[ti];
        const tableSeats = shuffle(table.seats);
        resultMap[tableSeats[0].id] = leader;
      });
    } else {
      const emptySeats      = ALL_SEATS.filter(s => !base[s.id]);
      const shuffledSeats   = shuffle(emptySeats);
      const shuffledMembers = shuffle(MEMBERS);
      shuffledMembers.forEach((name, i) => {
        if (i < shuffledSeats.length) resultMap[shuffledSeats[i].id] = name;
      });
    }

    const btnRect = btnRef.current?.getBoundingClientRect();
    const originX = btnRect ? btnRect.left + btnRect.width  / 2 - 24 : window.innerWidth  / 2;
    const originY = btnRect ? btnRect.top  + btnRect.height / 2 - 12 : window.innerHeight / 2;

    const newChips = Object.entries(resultMap).map(([seatId, name], i) => {
      const si = ALL_SEATS.find(s => s.id === seatId);
      let endX = originX, endY = originY;
      if (svgRef.current && si) {
        const sc = svgToScreen(svgRef.current, si.cx, si.cy);
        endX = sc.x - 24; endY = sc.y - 12;
      }
      return { key:`${isLeader?"l":"m"}-${i}-${Date.now()}`, name, isLeader,
               startX: originX, startY: originY, endX, endY,
               delay: i * (isLeader ? 0.045 : 0.028) };
    });

    setPhase("animating");
    setChips(newChips);

    const maxDelay = (newChips.length * (isLeader ? 0.045 : 0.028) + 0.8) * 1000;
    setTimeout(() => {
      const next = { ...base, ...resultMap };
      setAssigned(next);
      setChips([]);
      setPhase("idle");
      persist(next);
    }, maxDelay);
  }, [assigned, phase, persist]);

  const handlePwSubmit = useCallback(() => {
    if (pwInput === "990911") {
      if (modal === "unlock") {
        setLocked(false);
        setModal(null);
      } else if (modal === "confirm") {
        setModal(null);
        const draw = pendingDraw.current;
        pendingDraw.current = null;
        doExecuteDraw(draw);
      }
      setPwInput("");
      setPwError(false);
    } else {
      setPwError(true);
      setPwInput("");
    }
  }, [pwInput, modal]);

  const reset = useCallback(() => {
    if (phase !== "idle") return;
    const e = emptyAssigned();
    setAssigned(e);
    persist(e);
  }, [phase, persist]);

  const leadersDone = LEADERS.filter(n => Object.values(assigned).includes(n)).length;
  const membersDone = MEMBERS.filter(n => Object.values(assigned).includes(n)).length;
  const busy = phase !== "idle";

  return (
    <div style={{
      minHeight: "100vh",
      background: C.bgGrad,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      fontFamily: "-apple-system, 'SF Pro Display', 'Apple SD Gothic Neo', sans-serif",
      paddingBottom: 48,
    }}>
      {/* 배경 ambient orbs */}
      <div style={{ position:"fixed", inset:0, pointerEvents:"none", zIndex:0, overflow:"hidden" }}>
        <div style={{ position:"absolute", width:400, height:400, borderRadius:"50%",
          background:"radial-gradient(circle, rgba(94,92,230,0.12) 0%, transparent 70%)",
          top:-100, left:-100 }}/>
        <div style={{ position:"absolute", width:300, height:300, borderRadius:"50%",
          background:"radial-gradient(circle, rgba(45,212,191,0.07) 0%, transparent 70%)",
          bottom:0, right:-50 }}/>
      </div>

      {/* 헤더 */}
      <div style={{
        width: "100%",
        background: "rgba(255,255,255,0.03)",
        backdropFilter: "blur(30px)",
        WebkitBackdropFilter: "blur(30px)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        padding: "18px 20px 14px",
        boxSizing: "border-box",
        position: "relative", zIndex: 1,
      }}>
        <div style={{ fontSize:11, fontWeight:600, color:C.sub, letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>
          양고기 먹으러 가기 전에
        </div>
        <div style={{ fontSize:20, fontWeight:700, color:C.title, letterSpacing:-0.5 }}>
          🌸🤤🍀 자리를 뽑아볼게요 🥵✨🥑
        </div>
      </div>

      {/* 비밀번호 모달 */}
      {modal && (
        <div style={{
          position:"fixed", inset:0, zIndex:10000,
          background:"rgba(0,0,0,0.75)",
          backdropFilter:"blur(12px)",
          display:"flex", alignItems:"center", justifyContent:"center",
          padding:24,
        }} onClick={() => setModal(null)}>
          <div style={{
            background:"linear-gradient(145deg, rgba(20,18,50,0.98), rgba(10,10,20,0.98))",
            border:"1px solid rgba(245,166,35,0.5)",
            borderRadius:24,
            padding:"28px 24px",
            width:"100%", maxWidth:320,
            boxShadow:"0 0 60px rgba(245,166,35,0.2)",
          }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize:28, textAlign:"center", marginBottom:8 }}>🔐</div>
            <div style={{ fontSize:16, fontWeight:700, color:"#FFD580", textAlign:"center", marginBottom:4 }}>
              비밀번호 입력
            </div>
            <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)", textAlign:"center", marginBottom:20 }}>
              {modal === "unlock" ? "잠금을 해제합니다" : "뽑기를 실행합니다"}
            </div>
            <input
              autoFocus
              type="password"
              value={pwInput}
              onChange={e => { setPwInput(e.target.value); setPwError(false); }}
              onKeyDown={e => e.key === "Enter" && handlePwSubmit()}
              placeholder="비밀번호"
              style={{
                width:"100%", padding:"12px 16px",
                borderRadius:12,
                border:`1px solid ${pwError ? "rgba(255,80,80,0.6)" : "rgba(245,166,35,0.35)"}`,
                background:"rgba(255,255,255,0.05)",
                color:"#fff", fontSize:18, textAlign:"center",
                letterSpacing:6, outline:"none",
                boxSizing:"border-box",
                fontFamily:"inherit",
              }}
            />
            {pwError && (
              <div style={{ color:"rgba(255,100,100,0.9)", fontSize:12, textAlign:"center", marginTop:8 }}>
                틀렸어요 😅
              </div>
            )}
            <button onClick={handlePwSubmit} style={{
              width:"100%", marginTop:16,
              padding:"13px 0",
              borderRadius:12,
              border:"1px solid rgba(245,166,35,0.5)",
              background:"linear-gradient(135deg, rgba(245,166,35,0.3), rgba(245,120,10,0.2))",
              color:"#FFD580", fontWeight:700, fontSize:15,
              cursor:"pointer", fontFamily:"inherit",
              boxShadow:"0 4px 20px rgba(245,166,35,0.2)",
            }}>확인</button>
          </div>
        </div>
      )}

      {/* 컨트롤 */}
      <div style={{ width:"100%", maxWidth:600, padding:"20px 16px 0", boxSizing:"border-box", position:"relative", zIndex:1 }}>

        {/* 황금 잠금 버튼 */}
        <style>{`
          @keyframes marquee {
            0%   { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
        `}</style>
        <button
          onClick={() => { setModal("unlock"); setPwInput(""); setPwError(false); }}
          style={{
            width:"100%",
            marginBottom:10,
            padding:"13px 16px",
            borderRadius:16,
            border:"1px solid rgba(245,166,35,0.45)",
            background: locked
              ? "linear-gradient(135deg, rgba(245,166,35,0.16) 0%, rgba(245,130,10,0.08) 100%)"
              : "linear-gradient(135deg, rgba(245,166,35,0.26) 0%, rgba(245,130,10,0.15) 100%)",
            backdropFilter:"blur(24px)",
            WebkitBackdropFilter:"blur(24px)",
            boxShadow:"0 0 0 1px rgba(245,166,35,0.08), 0 2px 16px rgba(245,166,35,0.12)",
            cursor:"pointer",
            fontFamily:"inherit",
            overflow:"hidden",
            display:"flex",
            alignItems:"center",
            gap:10,
            position:"relative",
          }}
        >
          {/* 잠금 아이콘 */}
          <span style={{ fontSize:16, flexShrink:0 }}>{locked ? "🔒" : "🔓"}</span>

          {/* 콘텐츠 영역 */}
          <div style={{ flex:1, overflow:"hidden", minWidth:0 }}>
            {locked ? (
              /* 흐르는 텍스트 */
              <div style={{ overflow:"hidden", whiteSpace:"nowrap" }}>
                <span style={{
                  display:"inline-block",
                  animation:"marquee 14s linear infinite",
                  fontSize:11,
                  color:"rgba(255,213,128,0.75)",
                  fontWeight:500,
                }}>
                  {/* 두 번 반복해서 끊김 없이 */}
                  지금은 연습게임 ! 연습게임 ! 연습게임 ! 입니다 아래 보라색 민트색 버튼 등등 아무거나 눌러보세요 근데 이 버튼을 누르고 비밀번호를 누르면 진짜 찐 최종 확정입니다 근데 비밀번호는 조영서만 알아요&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;지금은 연습게임 ! 연습게임 ! 연습게임 ! 입니다 아래 보라색 민트색 버튼 등등 아무거나 눌러보세요 근데 이 버튼을 누르고 비밀번호를 누르면 진짜 찐 최종 확정입니다 근데 비밀번호는 조영서만 알아요&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                </span>
              </div>
            ) : (
              /* 잠금 해제 후 */
              <div style={{
                fontSize:16,
                fontWeight:800,
                color:"#FFD580",
                letterSpacing:-0.3,
                textAlign:"center",
              }}>
                ✅ 진짜 최종 확정
              </div>
            )}
          </div>

          {/* 상태 뱃지 */}
          <span style={{
            flexShrink:0,
            padding:"2px 8px",
            borderRadius:20,
            fontSize:10,
            fontWeight:700,
            background: locked ? "rgba(245,166,35,0.15)" : "rgba(245,166,35,0.3)",
            color:"#F5A623",
            border:"1px solid rgba(245,166,35,0.35)",
          }}>{locked ? "잠금" : "해제"}</span>
        </button>

        {/* 버튼 2개 */}
        <div style={{ display:"flex", gap:10, marginBottom:16 }}>
          <GlassButton accent="purple" onClick={() => runDraw(true)} disabled={busy} btnRef={leaderBtnRef}>
            <span style={{ fontSize:18, display:"block", marginBottom:2 }}>👑</span>
            1) 테이블장 앉히기
            <span style={{ display:"block", fontSize:6.5, opacity:0.35, marginTop:4, fontWeight:400, letterSpacing:0.1 }}>
              여러분들과 친해지고 싶어요 .. ❣️
            </span>
            <span style={{ display:"block", fontSize:11, opacity:0.6, marginTop:2, fontWeight:500 }}>
              {leadersDone}/8명 완료
            </span>
          </GlassButton>

          <GlassButton accent="mint" onClick={() => runDraw(false)} disabled={busy} btnRef={memberBtnRef}>
            <span style={{ fontSize:18, display:"block", marginBottom:2 }}>🎲</span>
            2) 사람들 앉히기
            <span style={{ display:"block", fontSize:6.5, opacity:0.35, marginTop:4, fontWeight:400, letterSpacing:0.1 }}>
              도파민을 위한 랜덤 ㄱㄱ
            </span>
            <span style={{ display:"block", fontSize:11, opacity:0.6, marginTop:2, fontWeight:500 }}>
              {membersDone}/23명 완료
            </span>
          </GlassButton>
        </div>

        {/* 명단 패널 */}
        <RosterPanel assigned={assigned} />

      </div>

      {/* 식당 맵 */}
      <div style={{
        width:"100%", maxWidth:600,
        padding:"0 16px",
        boxSizing:"border-box",
        position:"relative", zIndex:1,
      }}>
        <div style={{
          borderRadius: 24,
          overflow: "hidden",
          border: `1px solid ${C.mapBorder}`,
          boxShadow: `0 0 0 1px rgba(94,92,230,0.1), 0 24px 60px rgba(0,0,0,0.7), 0 0 80px rgba(94,92,230,0.08)`,
          background: C.mapBg,
        }}>
          <svg ref={svgRef} viewBox="0 0 600 820" width="100%" style={{ display:"block" }}>
            <defs>
              {/* 격자 패턴 */}
              <pattern id="grid" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M40 0 L0 0 0 40" fill="none" stroke={C.mapGrid} strokeWidth="0.8"/>
              </pattern>
              {/* 의자 글로우 필터들 */}
              <filter id="glowPurple" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <filter id="glowMint" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <filter id="glowPurpleSoft" x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="8" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              {/* 테이블 글로우 */}
              <filter id="tableGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="6" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>

            {/* 배경 */}
            <rect width="600" height="820" fill={C.mapBg}/>
            <rect width="600" height="820" fill="url(#grid)"/>

            {/* 벽 */}
            <rect x="8" y="8" width="584" height="804" rx="16"
              fill="none"
              stroke="rgba(94,92,230,0.20)"
              strokeWidth="1.5"/>

            {/* 중앙 통로 */}
            <line x1="300" y1="20" x2="300" y2="800"
              stroke="rgba(94,92,230,0.12)" strokeWidth="1"
              strokeDasharray="6,10"/>

            {/* 열 라벨 */}
            <text x="150" y="34" textAnchor="middle" fontSize="10" fontWeight="600"
              fill="rgba(94,92,230,0.45)" letterSpacing="2"
              fontFamily="-apple-system, 'SF Pro Display', sans-serif">LEFT</text>
            <text x="450" y="34" textAnchor="middle" fontSize="10" fontWeight="600"
              fill="rgba(94,92,230,0.45)" letterSpacing="2"
              fontFamily="-apple-system, 'SF Pro Display', sans-serif">RIGHT</text>

            {/* 입구 */}
            <text x="300" y="813" textAnchor="middle" fontSize="10" fontWeight="600"
              fill="rgba(255,255,255,0.2)" letterSpacing="1.5"
              fontFamily="-apple-system, 'SF Pro Display', sans-serif">ENTRANCE</text>
            <line x1="260" y1="808" x2="340" y2="808"
              stroke="rgba(255,255,255,0.1)" strokeWidth="1"/>

            {TABLES.map(table => (
              <RestaurantTable key={table.id} table={table} assigned={assigned}/>
            ))}
          </svg>
        </div>
      </div>

      {/* 날아가는 칩 */}
      {chips.map(chip => (
        <FloatingChip key={chip.key} {...chip}/>
      ))}

      {/* 초기화 버튼 — 하단 가운데 */}
      <div style={{ width:"100%", maxWidth:600, padding:"20px 16px 0", boxSizing:"border-box", display:"flex", justifyContent:"center" }}>
        <button onClick={reset} disabled={busy} style={{
          padding:"12px 40px",
          borderRadius:14,
          border:`1px solid ${busy ? "rgba(245,166,35,0.15)" : "rgba(245,166,35,0.45)"}`,
          background: busy
            ? "rgba(245,166,35,0.05)"
            : "linear-gradient(135deg, rgba(245,166,35,0.18) 0%, rgba(245,130,10,0.10) 100%)",
          backdropFilter:"blur(16px)",
          WebkitBackdropFilter:"blur(16px)",
          color: busy ? "rgba(245,166,35,0.25)" : "#FFD580",
          fontSize:14, fontWeight:700,
          cursor: busy ? "not-allowed" : "pointer",
          fontFamily:"inherit",
          boxShadow: busy ? "none" : "0 2px 16px rgba(245,166,35,0.15)",
          letterSpacing:0.3,
        }}>초기화</button>
      </div>
    </div>
  );
}
