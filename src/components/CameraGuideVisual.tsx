import { EXERCISES } from '../lib/exercises';
import type { ExerciseKey } from '../types';

/**
 * Simple, high-contrast diagram showing where to place the phone
 * (distance, height, and front/side/45° angle) for each exercise.
 */
export function CameraGuideDiagram({ exercise }: { exercise: ExerciseKey }) {
  const spec = EXERCISES[exercise];

  return (
    <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-4 space-y-3">
      <div className="relative w-full aspect-[16/9] bg-[#12151A] rounded-xl overflow-hidden border border-[#252A33]">
        <svg viewBox="0 0 360 202" className="w-full h-full" aria-label={`${spec.label} camera placement diagram`}>
          {/* Subtle floor line */}
          <line x1="16" y1="168" x2="344" y2="168" stroke="#252A33" strokeWidth="2" />

          {/* Camera sightline cone */}
          <polygon
            points={
              exercise === 'push_ups' || exercise === 'sit_ups'
                ? '76,148 296,76 296,174'
                : exercise === 'pull_ups' || exercise === 'chin_ups'
                  ? '76,92 290,26 290,170'
                  : '76,118 294,40 294,174'
            }
            fill="#C8F135"
            fillOpacity="0.09"
          />
          <line
            x1="76"
            y1={exercise === 'push_ups' || exercise === 'sit_ups' ? 148 : exercise === 'pull_ups' || exercise === 'chin_ups' ? 92 : 118}
            x2="255"
            y2={exercise === 'push_ups' || exercise === 'sit_ups' ? 140 : exercise === 'pull_ups' || exercise === 'chin_ups' ? 92 : 112}
            stroke="#C8F135"
            strokeWidth="1.5"
            strokeDasharray="5 5"
            strokeOpacity="0.7"
          />

          {/* Phone stand / prop */}
          {exercise === 'push_ups' || exercise === 'sit_ups' ? (
            // Floor-level phone
            <g>
              <rect x="54" y="132" width="18" height="34" rx="4" fill="#191D24" stroke="#FF5A1F" strokeWidth="2.5" />
              <circle cx="68" cy="142" r="2.2" fill="#C8F135" />
              <text x="63" y="185" textAnchor="middle" fill="#8F98A6" fontSize="10" fontFamily="JetBrains Mono, monospace">
                FLOOR
              </text>
            </g>
          ) : (
            // Elevated phone on tripod/shelf
            <g>
              <line
                x1="63"
                y1={exercise === 'pull_ups' || exercise === 'chin_ups' ? 108 : 134}
                x2="63"
                y2="168"
                stroke="#3A414E"
                strokeWidth="2.5"
              />
              <line x1="50" y1="168" x2="63" y2="152" stroke="#3A414E" strokeWidth="2" />
              <line x1="76" y1="168" x2="63" y2="152" stroke="#3A414E" strokeWidth="2" />
              <rect
                x="54"
                y={exercise === 'pull_ups' || exercise === 'chin_ups' ? 74 : 100}
                width="18"
                height="34"
                rx="4"
                fill="#191D24"
                stroke="#FF5A1F"
                strokeWidth="2.5"
              />
              <circle
                cx="68"
                cy={exercise === 'pull_ups' || exercise === 'chin_ups' ? 84 : 110}
                r="2.2"
                fill="#C8F135"
              />
              <text x="63" y="185" textAnchor="middle" fill="#8F98A6" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {spec.cameraHeight.toUpperCase()}
              </text>
            </g>
          )}

          {/* Distance arrow */}
          <line x1="88" y1="182" x2="232" y2="182" stroke="#FF5A1F" strokeWidth="1.5" />
          <polygon points="88,182 95,178 95,186" fill="#FF5A1F" />
          <polygon points="232,182 225,178 225,186" fill="#FF5A1F" />
          <text x="160" y="196" textAnchor="middle" fill="#FF7A3D" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            {spec.cameraDistance.toUpperCase()}
          </text>

          {/* Exercise-specific athlete silhouette */}
          {exercise === 'push_ups' && (
            <g stroke="#F4F6F8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <circle cx="218" cy="116" r="8" fill="#F4F6F8" stroke="none" />
              <line x1="226" y1="126" x2="286" y2="150" />
              <line x1="286" y1="150" x2="314" y2="164" />
              <line x1="234" y1="128" x2="234" y2="165" />
            </g>
          )}

          {exercise === 'sit_ups' && (
            <g stroke="#F4F6F8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <circle cx="226" cy="118" r="8" fill="#F4F6F8" stroke="none" />
              <line x1="230" y1="128" x2="250" y2="162" />
              <line x1="250" y1="162" x2="278" y2="132" />
              <line x1="278" y1="132" x2="306" y2="164" />
            </g>
          )}

          {(exercise === 'pull_ups' || exercise === 'chin_ups') && (
            <g>
              {/* Pull-up bar */}
              <line x1="205" y1="36" x2="305" y2="36" stroke="#8F98A6" strokeWidth="4" strokeLinecap="round" />
              <line x1="210" y1="36" x2="210" y2="168" stroke="#252A33" strokeWidth="3" />
              <line x1="300" y1="36" x2="300" y2="168" stroke="#252A33" strokeWidth="3" />
              <g stroke="#F4F6F8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
                <circle cx="255" cy="70" r="8" fill="#F4F6F8" stroke="none" />
                <line x1="255" y1="80" x2="255" y2="118" />
                <line x1="255" y1="84" x2="233" y2="58" />
                <line x1="233" y1="58" x2="238" y2="38" />
                <line x1="255" y1="84" x2="277" y2="58" />
                <line x1="277" y1="58" x2="272" y2="38" />
                <line x1="255" y1="118" x2="245" y2="152" />
                <line x1="255" y1="118" x2="265" y2="152" />
              </g>
            </g>
          )}

          {exercise === 'squats' && (
            <g stroke="#F4F6F8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <circle cx="254" cy="72" r="8" fill="#F4F6F8" stroke="none" />
              <line x1="254" y1="82" x2="268" y2="118" />
              <line x1="268" y1="118" x2="238" y2="132" />
              <line x1="238" y1="132" x2="250" y2="164" />
              <line x1="254" y1="88" x2="226" y2="96" />
            </g>
          )}

          {exercise === 'lunges' && (
            <g stroke="#F4F6F8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <circle cx="256" cy="68" r="8" fill="#F4F6F8" stroke="none" />
              <line x1="256" y1="78" x2="256" y2="118" />
              {/* Front leg */}
              <line x1="256" y1="118" x2="228" y2="128" />
              <line x1="228" y1="128" x2="228" y2="164" />
              {/* Back leg */}
              <line x1="256" y1="118" x2="276" y2="146" />
              <line x1="276" y1="146" x2="298" y2="158" />
            </g>
          )}

          {exercise === 'dips' && (
            <g>
              {/* Dip bars */}
              <line x1="236" y1="108" x2="276" y2="108" stroke="#8F98A6" strokeWidth="4" strokeLinecap="round" />
              <line x1="274" y1="108" x2="274" y2="168" stroke="#252A33" strokeWidth="3.5" />
              <g stroke="#F4F6F8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
                <circle cx="248" cy="62" r="8" fill="#F4F6F8" stroke="none" />
                <line x1="250" y1="72" x2="258" y2="114" />
                <line x1="250" y1="76" x2="262" y2="92" />
                <line x1="262" y1="92" x2="254" y2="108" />
                <line x1="258" y1="114" x2="264" y2="146" />
                <line x1="264" y1="146" x2="250" y2="156" />
              </g>
            </g>
          )}

          {exercise === 'burpees' && (
            <g>
              {/* Faint floor plank ghost */}
              <g stroke="#8F98A6" strokeOpacity="0.45" strokeWidth="3.5" strokeLinecap="round" fill="none">
                <circle cx="222" cy="142" r="5" fill="#8F98A6" fillOpacity="0.45" stroke="none" />
                <line x1="228" y1="146" x2="294" y2="162" />
              </g>
              {/* Standing pose */}
              <g stroke="#F4F6F8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
                <circle cx="264" cy="48" r="8" fill="#F4F6F8" stroke="none" />
                <line x1="264" y1="58" x2="264" y2="106" />
                <line x1="264" y1="66" x2="246" y2="44" />
                <line x1="264" y1="66" x2="282" y2="44" />
                <line x1="264" y1="106" x2="252" y2="158" />
                <line x1="264" y1="106" x2="276" y2="158" />
              </g>
            </g>
          )}

          {/* Angle tag in corner */}
          <text x="16" y="24" fill="#C8F135" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            {spec.cameraViewLabel.toUpperCase()}
          </text>
        </svg>
      </div>

      {/* 3 crisp setup specs */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-[#12151A] border border-[#252A33] rounded-xl py-2 px-2">
          <p className="text-[10px] text-[#8F98A6] font-medium">Distance</p>
          <p className="text-xs font-bold text-[#F4F6F8] mt-0.5">{spec.cameraDistance}</p>
        </div>
        <div className="bg-[#12151A] border border-[#252A33] rounded-xl py-2 px-2">
          <p className="text-[10px] text-[#8F98A6] font-medium">Height</p>
          <p className="text-xs font-bold text-[#F4F6F8] mt-0.5">{spec.cameraHeight}</p>
        </div>
        <div className="bg-[#12151A] border border-[#252A33] rounded-xl py-2 px-2">
          <p className="text-[10px] text-[#8F98A6] font-medium">Angle</p>
          <p className="text-xs font-bold text-[#C8F135] mt-0.5">{spec.cameraViewLabel}</p>
        </div>
      </div>

      <p className="text-xs text-[#8F98A6] leading-relaxed">{spec.visibilityHint}</p>
    </div>
  );
}

/**
 * Translucent dashed alignment silhouette rendered directly over the live camera
 * during positioning. Turns volt-lime once AI detects the required body parts.
 */
export function CameraBodyOutline({
  exercise,
  isReady,
}: {
  exercise: ExerciseKey;
  isReady: boolean;
}) {
  const stroke = isReady ? '#C8F135' : '#F4F6F8';
  const opacity = isReady ? 0.8 : 0.42;

  const isHorizontal = exercise === 'push_ups' || exercise === 'sit_ups';
  const isHang = exercise === 'pull_ups' || exercise === 'chin_ups';

  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-[5] px-6 pb-28 pt-14">
      <svg
        viewBox="0 0 260 380"
        className="w-full h-full max-w-[340px] max-h-[520px] transition-colors duration-200"
        aria-hidden="true"
      >
        {isHorizontal ? (
          <g stroke={stroke} strokeOpacity={opacity} strokeWidth="3" strokeDasharray="8 6" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <rect x="14" y="130" width="232" height="175" rx="22" strokeOpacity={opacity * 0.65} strokeWidth="2" />
            {exercise === 'push_ups' ? (
              <>
                <circle cx="58" cy="182" r="15" />
                <line x1="72" y1="192" x2="178" y2="238" />
                <line x1="178" y1="238" x2="226" y2="262" />
                <line x1="88" y1="198" x2="88" y2="265" />
              </>
            ) : (
              <>
                <circle cx="62" cy="196" r="15" />
                <line x1="74" y1="208" x2="122" y2="256" />
                <line x1="122" y1="256" x2="174" y2="210" />
                <line x1="174" y1="210" x2="222" y2="262" />
              </>
            )}
          </g>
        ) : isHang ? (
          <g stroke={stroke} strokeOpacity={opacity} strokeWidth="3" strokeDasharray="8 6" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <line x1="40" y1="36" x2="220" y2="36" strokeWidth="4" />
            <circle cx="130" cy="112" r="20" />
            <path d="M98,144 L162,144 L152,248 L108,248 Z" />
            <line x1="100" y1="146" x2="78" y2="40" />
            <line x1="160" y1="146" x2="182" y2="40" />
            <line x1="114" y1="248" x2="106" y2="340" />
            <line x1="146" y1="248" x2="154" y2="340" />
          </g>
        ) : (
          <g stroke={stroke} strokeOpacity={opacity} strokeWidth="3" strokeDasharray="8 6" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="130" cy="54" r="22" />
            <path d="M92,86 C92,80 168,80 168,86 L158,206 L102,206 Z" />
            <line x1="92" y1="92" x2="64" y2="186" />
            <line x1="168" y1="92" x2="196" y2="186" />
            <line x1="108" y1="206" x2="96" y2="342" />
            <line x1="152" y1="206" x2="164" y2="342" />
          </g>
        )}
      </svg>
    </div>
  );
}
