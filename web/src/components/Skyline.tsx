/** Decorative linework for the fictional municipal service portal. */
export function Skyline() {
  return (
    <svg viewBox="0 0 620 390" className="sky" aria-hidden="true">
      <defs>
        <linearGradient id="gold" x2="0" y2="1">
          <stop stopColor="#ffd590" />
          <stop offset="1" stopColor="#ffac62" />
        </linearGradient>
        <pattern id="windows" width="15" height="19" patternUnits="userSpaceOnUse">
          <rect x="4" y="6" width="4" height="8" rx="1" fill="#8bb2a3" opacity=".38" />
        </pattern>
        <g id="tree">
          <path d="M0 0V-35" stroke="#103f45" strokeWidth="5" />
          <ellipse cy="-48" rx="18" ry="32" fill="#3e9781" />
          <path
            d="M0-17V-59M0-35L-10-47M0-45L8-54"
            fill="none"
            stroke="#196358"
            strokeWidth="2.8"
          />
        </g>
        <g id="light">
          <path d="M0 0v-47q0-10 12-10h8" fill="none" stroke="#062e39" strokeWidth="3" />
          <path d="M10-55h16" stroke="#ffda8a" strokeWidth="4" strokeLinecap="round" />
        </g>
      </defs>
      <circle cx="418" cy="170" r="119" fill="url(#gold)" />
      {[139, 161, 185].map((r) => (
        <circle key={r} cx="418" cy="170" r={r} stroke="#98c4ac" fill="none" opacity=".16" />
      ))}
      <g stroke="#a0cbbc" strokeWidth="2" opacity=".5" strokeLinecap="round">
        <path d="M36 116h143m-87-9h79m301-6h123m-90-8h53M190 55h53" />
      </g>
      <path
        d="M150 100q9-7 19 0q10-10 20-6m-64 35q7-4 15 1q6-8 14-6m317-68q7-6 14 0q6-8 13-6"
        stroke="#b7daca"
        strokeWidth="2.5"
        fill="none"
      />
      <path
        fill="#2a6566"
        d="M0 237v-80h50v40h58v-70h65v83h40v-41h54v40h65v-47h39v48h73v-80h72v60h67v-24h37v115z"
      />
      <path
        id="buildings"
        d="M0 274V91h46v64h24v-18h42v58h36v-34h44v56h70v-45h18v-37h56v65h99v-27h44v-22h44v-51h53v60h44v124z"
        fill="#174c54"
      />

      <path
        d="M0 274V91h46v64h24v-18h42v58h36v-34h44v56h70v-45h18v-37h56v65h99v-27h44v-22h44v-51h53v60h44v124z"
        fill="url(#windows)"
      />
      <path d="M15 252h175v-84h79v84h183v-64h79v64h89v67H0" fill="#0c3942" />
      <g transform="translate(312 265)">
        <path d="M0-195v-42h3v42" fill="#ffe1a0" />
        <path d="M3-237q20-9 38 1v15q-17-9-38-1" fill="#82dfba" />
        <path d="M-52-134a52 52 0 0 1 104 0" fill="#6eae94" />
        <path d="M-6-185v-10h12v10M-22-133q0-36 22-53 22 17 22 53" fill="#9dceb0" />
        <path d="M-60-135h120v13H-60zM-111-83h222V0h-222z" fill="#b5d7b5" />
        <path d="M-132-86L0-142 132-86z" fill="#91bfa5" />
        <path d="M-125-83L0-135 125-83M-127-78h254" stroke="#eddfb7" strokeWidth="6" fill="none" />
        <circle cy="-106" r="10" fill="#265f60" />
        <path d="M0-111v6l4 2" stroke="#ffe3a5" strokeWidth="2" fill="none" />
        <path d="M-106 0v-72h212V0" fill="#2d6567" />
        {[-103, -77, -51, -25, 25, 51, 77, 103].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path d="M-5-74H5L6 0H-6Z" fill="#c5d9b1" />
            <path d="M-8-70H8M-8-4H8" stroke="#f9e4b5" strokeWidth="6" />
          </g>
        ))}
        <path d="M-13 0v-31a13 13 0 0 1 26 0V0" fill="#113a42" />
        <path d="M-118 1h236m-247 9h258" stroke="#c4dbb7" strokeWidth="7" />
      </g>
      {[23, 68, 127, 170, 453, 490, 577, 608].map((x, i) => (
        <use
          key={x}
          href="#tree"
          transform={`translate(${x} 277) scale(${0.75 + (i % 3) * 0.28})`}
        />
      ))}
      <path d="M0 266q111-27 222 12h173q143-46 225-13v125H0" fill="#176461" />
      <path d="M0 305q168-50 294-15t326-12v112H0" fill="#12404a" />
      <path d="M0 287q131 43 315 18t305-7" stroke="#52877b" strokeWidth="5" fill="none" />
      {Array.from({ length: 19 }, (_, i) => (
        <path
          key={i}
          d={`M${(29 + i * 113) % 560} ${326 + (i % 5) * 12}h${14 + (i % 7) * 8}`}
          stroke={i % 3 ? '#29746e' : '#e2c68a'}
          strokeWidth="3"
          opacity=".7"
          strokeLinecap="round"
        />
      ))}
      <use href="#light" x="81" y="288" />
      <use href="#light" x="543" y="285" />
      <path d="M0 310q86 22 160 80H0m620-75q-87 13-182 75h182" fill="#0a3039" />
    </svg>
  );
}
