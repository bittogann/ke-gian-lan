/*
 * Hình các vai Ma Sói và cảnh đêm, ngày. Vẽ cùng nét với nhân vật có sẵn: mảng màu phẳng, viền đen dày, viền trắng ngoài cùng như nhãn dán.
 * Bộ phận nào cử động thì bọc trong <g className="m-…">, cách cử động nằm ở chuyen-dong.jsx. Viền trắng của bộ phận đó bọc cùng lớp để đi theo.
 * Thêm vai: thêm một mục vào ART, hệ tọa độ giống Bust (đầu ở khoảng 28..75 x 22..80, thân xuống tới 150).
 */
import React, { useId } from "react";
import { Bust } from "./chung.jsx";

const INK = "#0B0B0F";
const LINE = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: "round", strokeLinecap: "round" };
/** Viền trắng ngoài cùng. d: các nét ghép thành bóng của phần vẽ sau đó. */
const Edge = ({ d, w = 9 }) => <g fill="#fff" stroke="#fff" strokeWidth={w} strokeLinejoin="round" strokeLinecap="round">{d.map((x) => <path key={x} d={x} />)}</g>;
const BODY = "M10 152 L15 106 Q20 94 32 89 L45 84 L64 82 L79 88 Q92 93 95 107 L101 152 Z";
const BODY_SHADE = "M79 88 Q92 93 95 107 L101 152 L78 152 Q84 116 70 85 Z";
/** Bàn tay nắm. */
const Fist = ({ x, y, skin, flip }) => (
  <g transform={`translate(${x} ${y})${flip ? " scale(-1 1)" : ""}`}><path d="M-8 -4 Q-9 -10 -2 -10 L7 -9 Q11 -5 9 2 Q7 9 -1 8 Q-8 7 -8 -4 Z" fill={skin} /><path d="M-2 -4 L8 -3 M-2 1 L8 2" fill="none" strokeWidth="1.8" /></g>
);
const Bottle = ({ x, y, r = 0, color, dark, children }) => {
  const d = "M-5 -20 L5 -20 L5 -10 Q15 -5 15 6 Q15 19 0 19 Q-15 19 -15 6 Q-15 -5 -5 -10 Z";
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <Edge d={[d]} />
      <g {...LINE}>
        <path d={d} fill="#E8F3FF" /><path d="M-13.500 2 Q-6 -2 0 2 Q7 6 13.500 1 Q15 17.500 0 17.500 Q-15 17.500 -13.500 2 Z" fill={color} stroke="none" />
        <path d="M3 17.500 Q14 15 13.500 3 Q9 12 3 17.500 Z" fill={dark} stroke="none" /><path d={d} fill="none" />
        <path d="M-6.500 -27 L6.500 -27 L5.500 -19 L-5.500 -19 Z" fill="#B9713F" /><path d="M-9 0 Q-9 -4 -5 -6" fill="none" stroke="#fff" strokeWidth="2.4" />{children}
      </g>
    </g>
  );
};

const WOLF_HEAD = "M17 52 Q17 26 32 17 Q49 8 68 17 Q82 25 83 45 L93 57 L82 60 L87 72 L74 72 L73 84 L62 78 Q50 90 36 84 Q20 76 17 52 Z";
const WOLF_EARS = "M22 34 Q13 14 17 -8 Q33 -2 43 14 Z M58 14 Q69 -3 86 -9 Q89 15 80 38 Z";
const WOLF_NOSE = "M33 50 Q18 50 7 57 Q-3 64 2 73 Q7 81 24 81 Q43 87 54 75 Q61 64 52 55 Q44 49 33 50 Z";
const PAW = "M96 78 L92 60 L101 68 L103 50 L110 65 L118 51 L119 68 L128 61 L122 82 Q120 92 122 104 L101 110 Z";
const HAT = { straw: "M-9 34 L46 -13 Q50 -16 54 -13 L110 29 Q84 42 50 43 Q16 44 -9 34 Z" };

const ART = {
  wolf: {
    glow: "#8FC1F5",
    draw: () => (
      <g>
        <Edge d={[BODY]} /><g className="m-paw"><Edge d={[PAW, "M84 100 L104 92 L122 104 L100 134 Z"]} /></g><g className="m-wolfhead"><Edge d={[WOLF_HEAD, WOLF_EARS]} /></g>
        <g {...LINE}>
          <g className="m-paw">
          <path d="M84 99 L103 96 L122 100 Q118 124 100 136 L88 124 Z" fill="#5C7196" />
          <path d={PAW} fill="#5C7196" /><path d="M92 60 L101 68 L98 74 Z M103 50 L110 65 L103 68 Z M118 51 L119 68 L112 66 Z M128 61 L124 76 L119 70 Z" fill="#fff" strokeWidth="2" />
          <path d="M103 86 Q110 80 116 86 Q115 94 109 94 Q103 93 103 86 Z" fill="#33425E" stroke="none" />
          </g>
          <path d={BODY} fill="#5C7196" /><path d={BODY_SHADE} fill="#43557A" stroke="none" />
          <path d="M34 92 L40 104 L45 97 L52 110 L58 98 L65 105 L68 90 Q52 100 34 92 Z" fill="#C6D3E8" />
          <path d="M10 152 L15 106 Q18 97 26 92 L34 108 L30 116 L38 122 L36 134 L46 138 L48 152 Z M79 88 Q92 93 95 107 L101 152 L62 152 L66 140 L74 134 L70 124 L79 116 L73 106 Z" fill="#0A56C2" />
          <path d="M88 96 Q94 100 95 107 L101 152 L84 152 Q90 120 84 91 Z" fill="#083F90" stroke="none" />
          <g className="m-wolfhead">
          <path d={WOLF_EARS} fill="#5C7196" /><path d="M24 24 Q19 12 21 1 Q30 6 35 15 Z M66 13 Q74 4 82 0 Q82 13 77 25 Z" fill="#F08A97" stroke="none" />
          <path d={WOLF_HEAD} fill="#5C7196" />
          <path d="M83 45 L93 57 L82 60 L87 72 L74 72 L73 84 L62 78 Q72 66 70 46 Q70 28 58 14 Q82 20 83 45 Z" fill="#43557A" stroke="none" />
          <path d="M42 14 L49 24 L54 13 L60 24 L66 16" fill="none" strokeWidth="2.2" />
          <path d={WOLF_NOSE} fill="#C6D3E8" />
          <path d="M6 71 Q18 76 30 71 Q42 68 50 60 Q52 74 42 79 Q30 84 20 80 Q9 80 6 71 Z" fill="#7A1620" />
          <path d="M22 80 Q30 73 41 74 Q37 81 29 81.500 Z" fill="#F08A97" stroke="none" />
          <path d="M11 73.500 L15 81 L19 74 Z M31 71.500 L36 80 L39 68.500 Z" fill="#fff" strokeWidth="1.8" />
          <path d="M-1 63 Q0 55 9 54 Q17 54 16 60 Q13 67 6 68 Q0 68 -1 63 Z" fill={INK} /><path d="M4 58.500 Q7 56.500 10 57.500" fill="none" stroke="#fff" strokeWidth="2" />
          <g className="eye"><path d="M24 42 L41 45 Q41 53 33 53 Q25 52 24 42 Z M50 44 L68 36 Q71 47 62 51 Q53 53 50 44 Z" fill="#FFD84D" strokeWidth="2.2" />
          <g className="pupil"><ellipse cx="34" cy="48" rx="2" ry="3.600" fill={INK} stroke="none" /><ellipse cx="60" cy="45" rx="2.200" ry="4.200" fill={INK} stroke="none" /></g></g>
          <path d="M20 37 L41 43 M50 42 L70 31" fill="none" strokeWidth="4.600" />
          </g>
        </g>
      </g>
    ),
  },
  villager: {
    glow: "#F2C230",
    draw: () => (
      <g>
        <Edge d={[BODY, "M88 104 L108 118 L104 134 L88 134 Z"]} /><g className="m-lamp"><Edge d={["M97 112 L121 112 L124 148 L94 148 Z", "M109 112 L109 98"]} /></g>
        <g {...LINE}>
          <path d={BODY} fill="#4A90E2" /><path d={BODY_SHADE} fill="#2F74C8" stroke="none" />
          <path d="M43 85 Q54 100 67 83" fill="none" stroke="#0B4AA8" strokeWidth="5" /><path d="M55 95 L56 152" fill="none" /><path d="M60 108 h4 M60 122 h4 M60 136 h4" fill="none" strokeWidth="3" />
          <path d="M20 128 L38 126 L38 146 L19 147 Z" fill="#2F74C8" strokeWidth="2.2" />
        </g>
        <g className="m-head"><Bust a={{ skin: "c", hair: "bob", hc: "#1B1512", hs: "#3B2A20", mouth: "smile" }} body={false} />
        <g className="m-hat"><g transform="translate(0 -7)">
          <Edge d={[HAT.straw]} />
        <g {...LINE}>
          <path d="M27 42 Q30 70 48 81 M71 42 Q70 66 54 80" fill="none" stroke="#7A4A1E" strokeWidth="2.4" />
          <path d={HAT.straw} fill="#F0CB6B" /><path d="M54 -13 L110 29 Q92 38 72 41 Q68 12 50 -15 Z" fill="#D9A63F" stroke="none" />
          <path d="M34 -3 Q51 4 67 -3 M19 9.500 Q50 20 82 8 M4 22.500 Q50 35 97 19.500" fill="none" stroke="#A8762A" strokeWidth="2" /><path d={HAT.straw} fill="none" />
        </g>
        </g></g></g>
        <g {...LINE}>
          <path d="M86 98 Q98 104 107 112 L98 128 L80 124 Z" fill="#4A90E2" />
          <g className="m-lamp">
          <path d="M99 112 Q109 98 119 112" fill="none" strokeWidth="3" />
          <path d="M96 112 L122 112 L119 119 L99 119 Z" fill="#7A4A1E" /><path d="M99 119 L119 119 L122 141 L96 141 Z" fill="#FFE9A8" /><path className="m-flame" d="M109 122 Q117 131 109 138 Q101 131 109 122 Z" fill="#F59E0B" strokeWidth="1.8" /><path d="M94 141 L124 141 L122 149 L96 149 Z" fill="#7A4A1E" />
          </g>
          <Fist x={108} y={107} skin="#E0A06C" />
        </g>
      </g>
    ),
  },
  seer: {
    glow: "#C084FC",
    draw: () => (
      <g>
        <Edge d={[BODY]} />
        <g {...LINE}>
          <path d={BODY} fill="#5B3FA8" /><path d={BODY_SHADE} fill="#432C82" stroke="none" />
          <path d="M44 84 L55 104 L66 82" fill="none" stroke="#F2C230" strokeWidth="5" /><path d="M44 84 L55 104 L66 82" fill="none" strokeWidth="1.400" transform="translate(0 3.500)" />
        </g>
        <g className="m-head"><Bust a={{ skin: "a", hair: "hood", hc: "#5B3FA8", hs: "#432C82", mouth: "smirk" }} body={false} />
        <g {...LINE}>
          <path d="M29 44 Q26 21 48 17 Q74 17 75 45" fill="none" stroke="#F2C230" strokeWidth="4" />
          <g className="eye" style={{ animationDelay: "-2s" }}><path d="M34 15 Q49 1 65 13 Q51 27 34 15 Z" fill="#fff" /><g className="pupil"><circle cx="50" cy="13" r="5.400" fill="#4A90E2" strokeWidth="2" /><circle cx="50" cy="13" r="2.200" fill={INK} stroke="none" /><circle cx="48.400" cy="11.200" r="1.200" fill="#fff" stroke="none" /></g></g>
        </g></g>
        <Edge d={["M53 98 m-26 26 a26 26 0 1 0 52 0 a26 26 0 1 0 -52 0", "M30 146 h46"]} />
        <g {...LINE}>
          <path d="M33 143 L73 143 L79 153 L27 153 Z" fill="#F2C230" />
          <circle cx="53" cy="122" r="25" fill="#8FC1F5" /><path d="M70 104 Q82 122 68 141 Q58 149 46 146 Q72 136 70 104 Z" fill="#4A90E2" stroke="none" />
          <path className="m-star" d="M53 106 L57 117 L68.500 117.500 L59.500 124.500 L62.500 136 L53 129.500 L43.500 136 L46.500 124.500 L37.500 117.500 L49 117 Z" fill="#FFF3C4" strokeWidth="2.2" />
          <path d="M35 113 Q39 104 47 101" fill="none" stroke="#fff" strokeWidth="3.600" /><circle className="m-shine" cx="53" cy="122" r="24" fill="#fff" stroke="none" /><circle cx="53" cy="122" r="25" fill="none" />
          <path d="M10 124 Q12 112 22 112 L32 116 Q37 121 33 125 L24 124 L35 131 Q37 137 31 138 L18 137 Q10 134 10 124 Z" fill="#F7C9A3" />
          <path d="M97 122 Q95 110 85 111 L74 115 Q69 120 73 124 L82 123 L71 130 Q69 136 75 137 L88 136 Q97 133 97 122 Z" fill="#F7C9A3" />
          {[[20, 98, 0], [88, 94, 0.8], [104, 74, 1.6]].map(([x, y, s]) => <path key={x} className="m-spark" style={{ animationDelay: `${s}s` }} d={`M${x} ${y - 9} L${x + 2.6} ${y - 2.6} L${x + 9} ${y} L${x + 2.6} ${y + 2.6} L${x} ${y + 9} L${x - 2.6} ${y + 2.6} L${x - 9} ${y} L${x - 2.6} ${y - 2.6} Z`} fill="#FFD84D" strokeWidth="1.8" />)}
        </g>
      </g>
    ),
  },
  guard: {
    glow: "#4A90E2",
    draw: (id) => (
      <g>
        <Edge d={[BODY]} />
        <g {...LINE}>
          <path d={BODY} fill="#A9B9D3" /><path d={BODY_SHADE} fill="#7F93B4" stroke="none" />
          <path d="M15 106 Q20 92 34 89 Q40 98 36 110 Q24 116 14 112 Z M79 88 Q92 92 96 108 Q86 116 74 110 Q72 98 79 88 Z" fill="#DDE6F2" />
          <path d="M38 110 L74 108 L78 152 L34 152 Z" fill="#0A56C2" />
        </g>
        <g className="m-head"><g className="m-plume"><Edge d={["M50 10 Q54 -14 82 -14 Q100 -10 96 14 Q88 4 74 6 L62 14 Z"]} /></g>
        <Bust a={{ skin: "b", hair: "buzz", hc: "#1A1310", hs: "#1A1310", mouth: "flat" }} body={false} />
        <Edge d={["M20 48 Q16 6 50 5 Q86 5 84 50 L84 74 L73 70 L72 40 L28 42 L29 66 L20 62 Z"]} w={7} />
        <g {...LINE}>
          <g className="m-plume"><path d="M50 10 Q54 -14 82 -14 Q100 -10 96 14 Q88 4 74 6 L62 14 Z" fill="#EF4444" /><path d="M58 4 Q68 -6 84 -5" fill="none" stroke="#B42525" /></g>
          <path d="M20 48 Q16 6 50 5 Q86 5 84 50 L84 76 L72 80 L72 42 Q50 34 28 42 L30 74 L21 66 Z" fill="#DDE6F2" />
          <path d="M62 7 Q86 12 84 50 L84 76 L72 80 L72 42 L68 40 Q74 20 62 7 Z" fill="#A9B9D3" stroke="none" />
          <path d="M20 38 Q48 27 84 38 L84 47 Q50 34 20 47 Z" fill="#F2C230" /><path d="M43 36 L50 34 L51 58 L46 60 Z" fill="#DDE6F2" />
          <path d="M34 18 Q40 12 48 12" fill="none" stroke="#fff" strokeWidth="3.400" /><circle cx="26" cy="54" r="1.600" fill={INK} stroke="none" /><circle cx="78" cy="56" r="1.600" fill={INK} stroke="none" />
          <path d="M20 48 Q16 6 50 5 Q86 5 84 50 L84 76 L72 80 L72 42 Q50 34 28 42 L30 74 L21 66 Z" fill="none" />
        </g></g>
        <g className="m-shield">
        <Edge d={["M56 98 Q80 100 90 90 Q102 98 122 94 Q126 134 92 156 Q58 140 56 98 Z"]} />
        <g {...LINE}>
          <path d="M56 98 Q80 100 90 90 Q102 98 122 94 Q126 134 92 156 Q58 140 56 98 Z" fill="#F2C230" />
          <path d="M63 105 Q80 106 90 98 Q102 104 115 101.500 Q117 130 92 147 Q65 133 63 105 Z" fill="#0A56C2" strokeWidth="2.200" />
          <path d="M90 98 Q102 104 115 101.500 Q117 130 92 147 Z" fill="#083F90" stroke="none" />
          <path d="M90 106 L94 116.500 L105 116.500 L96.500 123.500 L100 134.500 L90.500 128 L81.500 134.500 L84.500 123.500 L76 117 L87 116.500 Z" fill="#fff" strokeWidth="2.200" />
          <clipPath id={id}><path d="M63 105 Q80 106 90 98 Q102 104 115 101.500 Q117 130 92 147 Q65 133 63 105 Z" /></clipPath>
          <g clipPath={`url(#${id})`}><path className="m-glint" d="M44 88 H58 L38 156 H24 Z" fill="#fff" stroke="none" /></g>
        </g></g>
      </g>
    ),
  },
  witch: {
    glow: "#34D399",
    draw: () => (
      <g>
        <Edge d={[BODY, "M18 100 L-4 92 L-8 112 L14 126 Z", "M90 98 L112 90 L116 110 L94 124 Z"]} />
        <g {...LINE}><path d={BODY} fill="#2B2F77" /><path d={BODY_SHADE} fill="#1D2059" stroke="none" /><path d="M36 90 Q55 112 74 87 L66 82 Q55 94 45 84 Z" fill="#7E22CE" /></g>
        <g className="m-head"><Bust a={{ skin: "a", hair: "long", hc: "#E8622C", hs: "#F79A5C", mouth: "smirk" }} body={false} />
        <g transform="translate(0 -6)">
          <Edge d={["M-8 32 Q10 22 28 22 Q36 -2 62 -16 L74 -8 Q66 -4 70 6 Q74 16 76 21 Q98 20 108 27 Q88 42 48 42 Q10 42 -8 32 Z"]} />
        <g {...LINE}>
          <path d="M-8 32 Q10 22 28 22 L76 21 Q98 20 108 27 Q88 42 48 42 Q10 42 -8 32 Z" fill="#2B2F77" />
          <path d="M26 26 Q32 -4 62 -16 L76 -7 Q66 -4 70 6 Q75 17 77 25 Q52 34 26 26 Z" fill="#2B2F77" /><path d="M62 -16 L76 -7 Q66 -4 70 6 Q75 17 77 25 L66 28 Q66 2 58 -14 Z" fill="#1D2059" stroke="none" />
          <path d="M28 17 Q50 25 74 15 L77 25 Q52 34 26 26 Z" fill="#7E22CE" /><path d="M46 18.500 L57 18 L58 29 L46 30 Z" fill="#F2C230" /><path d="M49.500 22 L54 21.800 L54.300 26 L49.700 26.300 Z" fill="#7E22CE" strokeWidth="1.600" />
          <path d="M40 4 Q44 -3 52 -7" fill="none" stroke="#5A60B8" strokeWidth="3" />
        </g></g></g>
        <g {...LINE}>
          <path d="M34 90 Q20 90 4 104 L14 124 Q26 120 34 110 Z M80 88 Q94 88 108 102 L98 122 Q86 118 78 108 Z" fill="#2B2F77" />
        </g>
        <g {...LINE} strokeWidth="2">{[[-4, 66, 4, 0, "#34D399"], [6, 62, 3, 1.1, "#34D399"], [118, 64, 4, 0.5, "#EF4444"], [110, 60, 3, 1.6, "#EF4444"]].map(([x, y, r, s, c]) => <circle key={x} className="m-bub" style={{ animationDelay: `${s}s` }} cx={x} cy={y} r={r} fill={c} />)}</g>
        <g className="m-pota"><Bottle x={2} y={96} r={-12} color="#34D399" dark="#0E9F6E"><path d="M0 1 V11 M-5 6 H5" fill="none" stroke="#fff" strokeWidth="3.600" /></Bottle><g {...LINE}><Fist x={6} y={116} skin="#F7C9A3" /></g></g>
        <g className="m-potb"><Bottle x={112} y={94} r={12} color="#EF4444" dark="#B42525"><path d="M-6 5 Q-6 -1 0 -1 Q6 -1 6 5 Q6 8 3.500 9 L3.500 12 L-3.500 12 L-3.500 9 Q-6 8 -6 5 Z" fill="#fff" strokeWidth="1.600" /><circle cx="-2.300" cy="5" r="1.500" fill={INK} stroke="none" /><circle cx="2.300" cy="5" r="1.500" fill={INK} stroke="none" /></Bottle><g {...LINE}><Fist x={106} y={114} skin="#F7C9A3" flip /></g></g>
      </g>
    ),
  },
  hunter: {
    glow: "#F59E0B",
    draw: () => (
      <g>
        <Edge d={[BODY]} />
        <g {...LINE}>
          <path d={BODY} fill="#2F6B4F" /><path d={BODY_SHADE} fill="#1F4D38" stroke="none" />
          <path d="M43 85 L55 108 L67 82 L74 90 L60 122 L55 114 L48 122 L34 92 Z" fill="#8A5A2B" /><path d="M55 114 L56 152" fill="none" />
        </g>
        <g className="m-head"><Bust a={{ skin: "a", hair: "buzz", hc: "#7A3E17", hs: "#7A3E17", mouth: "flat", beard: true }} body={false} />
        <g transform="translate(0 -7)">
          <Edge d={["M-4 36 Q12 26 26 26 Q28 2 44 3 Q52 7 60 2 Q74 0 77 24 Q94 22 106 30 Q86 44 48 44 Q14 44 -4 36 Z"]} />
          <g className="m-feather"><Edge d={["M74 20 Q84 -4 104 -12 Q104 8 82 24 Z"]} /><g {...LINE}><path d="M74 20 Q82 -4 104 -12 Q106 8 82 24 Z" fill="#EF4444" /><path d="M78 19 Q88 4 101 -8" fill="none" strokeWidth="1.800" /></g></g>
        <g {...LINE}>
          <path d="M-4 36 Q12 26 26 26 L77 24 Q94 22 106 30 Q86 44 48 44 Q14 44 -4 36 Z" fill="#8A5A2B" />
          <path d="M25 29 Q26 2 44 3 Q52 7 60 2 Q76 0 78 27 Q52 36 25 29 Z" fill="#8A5A2B" /><path d="M60 2 Q76 0 78 27 L67 30 Q70 12 60 2 Z" fill="#6B431D" stroke="none" />
          <path d="M26 20 Q52 28 77 18 L78 27 Q52 36 25 29 Z" fill="#1F4D38" /><path d="M36 14 Q37 9 42 8" fill="none" stroke="#C08A4E" strokeWidth="3" />
        </g>
        </g></g>
        <g className="m-gun">
        <Edge d={["M-14 140 L8 126 L38 113 L117 79 L122 88 L62 114 L40 125 L24 132 L2 154 Z"]} />
        <g {...LINE}>
          <path d="M38 114 L117 80 L120 87 L42 122 Z" fill="#4B5568" /><path d="M112 78 L119 75 L124 88 L117 91 Z" fill="#33425E" />
          <path d="M-14 140 L8 126 L38 113 L58 105 L62 114 L40 125 L24 132 L2 154 Z" fill="#B9713F" /><path d="M2 154 L24 132 L62 114 L60 109.500 L20 127 L-6 149 Z" fill="#955629" stroke="none" />
          <path d="M34 126 Q38 136 47 130 L45 122" fill="none" /><path d="M46 109 L52 100 L57 102 L54 107" fill="#33425E" />
          <path d="M96 100 Q98 116 86 122 L70 116 L74 104 Z" fill="#2F6B4F" /><path d="M14 112 Q8 126 18 136 L34 130 L30 116 Z" fill="#2F6B4F" />
          <Fist x={76} y={106} skin="#F7C9A3" flip /><Fist x={34} y={124} skin="#F7C9A3" />
          <path className="m-flash" d="M122 81 L126 66 L133 73 L143 58 L143 72 L156 68 L147 78 L160 86 L145 86 L146 99 L136 90 L128 98 Z" fill="#FFD84D" />
        </g></g>
      </g>
    ),
  },
};

/**
 * Hình một vai. plain: chỉ nhân vật, không có quầng sáng phía sau. live: cho cử động.
 * mood: động tác một lần, "howl" (Sói hú), "cheer" (Dân Làng tung nón), "shoot" (Thợ Săn bắn).
 */
function RoleArt({ role, plain, dead, live, mood = "", className = "" }) {
  const id = useId();
  const art = ART[role];
  if (!art) return null;
  return (
    <svg viewBox="-24 -30 158 184" className={`${live ? `live ${mood}` : ""} ${className}`} aria-hidden="true" style={{ overflow: "visible", ...(dead ? { filter: "grayscale(1)", opacity: 0.6 } : null) }}>
      {!plain && <circle cx="55" cy="72" r="74" fill={art.glow} opacity=".22" />}
      <g className="m-breath">{art.draw(id)}</g>
    </svg>
  );
}

const STARS = [[26, 96, 1.6], [74, 30, 1.2], [122, 82, 1.3], [158, 18, 1.1], [204, 66, 1.6], [236, 14, 1.2], [48, 60, 1.1], [98, 120, 1.2], [262, 104, 1.3], [366, 22, 1.3]];
/**
 * Cảnh nền: "night" có trăng và làng ngủ, "day" có mặt trời. Nằm dưới cùng, không bấm được.
 * rise: mặt trời mọc lên từ sau làng. Cảnh nền không chạy gì lặp lại, vì phía trên có khung mờ.
 * Mọi hình nằm ở nửa dưới, vì sao và mây nằm sau tiêu đề dễ đọc nhầm thành dấu tiếng Việt.
 */
function Sky({ when, rise }) {
  const id = useId();
  const night = when === "night";
  return (
    <div className={`absolute inset-0 pointer-events-none overflow-hidden ${rise ? "sunup" : ""}`} aria-hidden="true" style={{ background: night ? "linear-gradient(#0A1030,#111B45 55%,#0B1024)" : "linear-gradient(#174A8F,#143B70 45%,#0B1526)" }}>
      {rise && <div className="dark absolute inset-0 bg-[#0A1030]" />}
      <svg viewBox="0 0 390 260" className="absolute bottom-0 left-0 w-full" preserveAspectRatio="xMidYMax slice">
        {night ? <>
          <clipPath id={id}><circle cx="318" cy="78" r="30" /></clipPath>
          {STARS.map(([x, y, w]) => <circle key={x} cx={x} cy={y} r={w} fill="#fff" opacity=".45" />)}
          <circle cx="318" cy="78" r="44" fill="#FFE9A8" opacity=".07" /><circle cx="318" cy="78" r="30" fill="#FFE9A8" opacity=".5" />
          <g clipPath={`url(#${id})`} fill="#D9BE6E" opacity=".4"><circle cx="308" cy="68" r="6" /><circle cx="329" cy="89" r="8" /><circle cx="327" cy="62" r="4" /></g>
        </> : <><g className="sun"><circle cx="318" cy="78" r="44" fill="#FFD84D" opacity=".12" /><circle cx="318" cy="78" r="28" fill="#FFD84D" opacity=".8" /></g><path d="M20 106 Q24 88 44 92 Q54 74 74 86 Q96 82 96 106 Z M170 60 Q174 48 188 50 Q198 38 210 48 Q226 48 224 60 Z" fill="#fff" opacity=".12" /></>}
        <g transform="translate(0 140)">
          <path d="M0 120 V74 L22 52 L46 74 V60 L74 34 L104 60 V82 L128 82 V66 L150 48 L172 66 V88 L214 88 V62 L240 38 L268 62 V80 L292 80 V68 L316 48 L342 68 V86 L364 86 L364 58 L390 40 V120 Z" fill={night ? "#070B1C" : "#0A1830"} />
          {night && <path d="M70 66 h9 v10 h-9 Z M236 66 h9 v10 h-9 Z M312 74 h8 v9 h-8 Z M20 80 h7 v8 h-7 Z" fill="#F59E0B" opacity=".25" />}
        </g>
      </svg>
    </div>
  );
}

/** Tranh trên thẻ chọn game Ma Sói: sói rình sau lưng dân làng dưới trăng. */
const WolfScene = ({ className = "" }) => (
  <svg viewBox="0 0 300 170" className={`live ${className}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <circle cx="166" cy="74" r="62" fill="#FFE9A8" />
    <g fill="#D9BE6E" opacity=".7"><circle cx="146" cy="46" r="9" /><circle cx="196" cy="56" r="12" /><circle cx="178" cy="24" r="5" /></g>
    <g transform="translate(150 26) scale(1.08)"><g className="m-breath">{ART.wolf.draw()}</g></g>
    <g transform="translate(34 48) scale(.98)"><g className="m-breath">{ART.villager.draw()}</g></g>
  </svg>
);

/** Màn trời sập tối mở đầu mỗi đêm: mặt trời lặn, trăng lên, Sói hú. Mọi máy thấy như nhau. Chạm là tắt. */
const Nightfall = ({ round, onClose }) => (
  <div className="dusk absolute inset-0 z-30 overflow-hidden bg-[#0A1030]" data-testid="nightfall" onClick={onClose}>
    <svg viewBox="0 0 390 700" className="absolute inset-0 w-full h-full" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="390" height="700" fill="#111B45" /><rect className="day" y="-400" width="390" height="1100" fill="#2A6CC0" />
      <g className="stars" fill="#fff">{STARS.map(([x, y, w]) => <circle key={x} cx={x} cy={y * 2.2 + 20} r={w * 1.5} />)}</g>
      <circle className="sun" cx="195" cy="250" r="70" fill="#FFD84D" />
      <g className="moon"><circle cx="195" cy="270" r="158" fill="#FFE9A8" opacity=".12" /><circle cx="195" cy="270" r="128" fill="#FFE9A8" /><g fill="#D9BE6E" opacity=".7"><circle cx="118" cy="226" r="17" /><circle cx="272" cy="306" r="22" /><circle cx="262" cy="206" r="11" /></g></g>
      <g className="beast live howl"><g transform="translate(108 236) scale(1.6)">{ART.wolf.draw()}</g></g>
      <path d="M0 700 V486 L34 456 L70 486 V466 L112 430 L152 466 V474 H238 V460 L278 426 L318 460 V484 L352 454 L390 486 V700 Z" fill="#070B1C" />
      <path className="lit" d="M103 482 h16 v18 h-16 Z M270 480 h16 v18 h-16 Z M28 500 h13 v15 h-13 Z M346 500 h13 v15 h-13 Z" fill="#F59E0B" />
    </svg>
    <div className="name absolute inset-x-0 bottom-[14%] text-center"><p className="comic title text-[60px] leading-tight">Đêm {round}</p><p className="font-bold text-lg mt-3">Trời tối rồi, mọi người nhắm mắt lại</p></div>
  </div>
);

export { RoleArt, Sky, WolfScene, Nightfall };
