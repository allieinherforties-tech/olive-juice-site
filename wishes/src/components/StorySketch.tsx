/**
 * The story sketch (Iris, art_xO9A9Fmy — Allie approved the 5% treatment):
 * a hand-drawn living room — figure with curly hair + glasses on the rug,
 * back three-quarter, watching a wood-cabinet CRT — as a single warm-graphite
 * inline SVG. Decorative only: the wrapper is aria-hidden and pointer-events
 * none (set with the positioning in the caller's CSS module); the ink tone
 * and opacity live there too, so the treatment stays asset-agnostic.
 *
 * One scene serves both surfaces: `xMidYMax slice` anchors the crop low so
 * phone (390x844 reference) keeps the figure and floor as a hint of the
 * room, while desktop shows the full scene — at the 1024x640 reference the
 * slice crop is a few units of top wall, dissolved by the radial mask.
 * Static by design — no motion (spec's no-go list).
 */
export default function StorySketch({ className }: { className: string }) {
  return (
    <div aria-hidden="true" className={className}>
      <svg
        viewBox="0 0 1200 760"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        preserveAspectRatio="xMidYMax slice"
      >
        {/* wall paneling */}
        <path d="M40 60 q6 180 0 300" strokeWidth="1.4" />
        <path d="M120 40 q8 200 0 340" strokeWidth="1.4" />
        <path d="M200 70 q5 170 0 280" strokeWidth="1.4" />
        <path d="M980 60 q6 180 0 320" strokeWidth="1.4" />
        <path d="M1060 50 q8 190 0 330" strokeWidth="1.4" />
        <path d="M1140 70 q5 170 0 290" strokeWidth="1.4" />
        {/* picture frames */}
        <rect x="250" y="70" width="90" height="66" rx="3" />
        <path d="M262 118 l26-28 18 18 14-14 22 24" strokeWidth="1.6" />
        <rect x="840" y="80" width="76" height="58" rx="3" />
        <path d="M852 122 l20-22 14 13 12-11 18 20" strokeWidth="1.6" />
        {/* the TV */}
        <path d="M880 470 h260 v240 h-260 z" strokeWidth="3" />
        <path d="M895 488 h180 v150 h-180 z" strokeWidth="2.6" />
        <path d="M900 620 q80 -14 170 0" strokeWidth="1.6" />
        <circle cx="1062" cy="512" r="10" strokeWidth="1.8" />
        <circle cx="1062" cy="548" r="10" strokeWidth="1.8" />
        <path d="M1052 585 h48 M1052 605 h48 M1052 625 h48" strokeWidth="1.6" />
        <path d="M900 560 q60 -18 170 -6" strokeWidth="1.4" />
        {/* antenna */}
        <path d="M1005 470 l-45 -85 M1005 470 l50 -88" strokeWidth="2" />
        <circle cx="958" cy="383" r="3" fill="currentColor" />
        <circle cx="1057" cy="380" r="3" fill="currentColor" />
        {/* TV legs / cabinet */}
        <path d="M890 710 l-14 30 M1130 710 l14 30" strokeWidth="2.2" />
        {/* Allie, seated on rug, back three-quarter view, watching TV */}
        <path d="M420 690 q-8 -60 22 -98" strokeWidth="2.6" />
        <path
          d="M442 592 q-30 -18 -22 -54 q8 -34 46 -34 q40 0 46 36 q6 34 -24 52"
          strokeWidth="2.6"
        />
        <path d="M436 512 q-12 -20 6 -34 q18 -13 36 0 q16 12 8 30" strokeWidth="2" />
        <path d="M470 470 q-24 -30 8 -52 q30 -20 52 4" strokeWidth="2" />
        <path d="M486 500 q22 -26 6 -52" strokeWidth="1.8" />
        <path d="M440 502 q4 30 14 44 M492 506 q-2 28 -12 42" strokeWidth="1.6" />
        {/* glasses hint */}
        <path d="M446 538 q10 -6 20 0" strokeWidth="1.6" />
        {/* arm to floor */}
        <path d="M452 610 q-30 30 -24 78" strokeWidth="2.4" />
        <path d="M470 606 q-16 36 -10 82" strokeWidth="2.4" />
        {/* legs stretched toward TV */}
        <path d="M470 690 q80 -14 170 -20 q90 -6 150 -10" strokeWidth="2.6" />
        <path d="M480 706 q90 -16 160 -20 q70 -4 130 -6" strokeWidth="2.6" />
        {/* sneakers */}
        <path d="M782 654 q28 -2 34 10 q4 10 -12 14 l-30 2 z" strokeWidth="2.2" />
        <path d="M770 674 q30 0 42 12" strokeWidth="1.8" />
        {/* rug */}
        <path d="M180 740 q300 -34 560 -18 q220 12 400 24" strokeWidth="1.8" />
        <path d="M240 756 q280 -26 520 -12 q180 10 330 18" strokeWidth="1.4" />
        {/* side table + mug */}
        <path d="M120 620 h150 M135 620 l-8 130 M255 620 l10 130" strokeWidth="2.2" />
        <path d="M158 596 h56 v-40 h-56 z" strokeWidth="2" />
        <path d="M214 566 q20 6 0 24" strokeWidth="1.8" />
        <path d="M120 620 q-10 66 -6 130 M270 620 q12 66 8 130" strokeWidth="1.6" />
        <path d="M130 750 h146" strokeWidth="1.6" />
        {/* floor line */}
        <path d="M20 560 q120 -14 300 -10" strokeWidth="1.4" />
        <path d="M1150 620 q24 60 20 130" strokeWidth="1.4" />
      </svg>
    </div>
  );
}
