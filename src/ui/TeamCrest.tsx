import React from 'react';
import type { TeamProfile } from '../core/types';

interface TeamCrestProps {
  team: TeamProfile;
  size?: number;
}

export const TeamCrest: React.FC<TeamCrestProps> = ({ team, size = 36 }) => {
  const { primary, secondary, accent } = team.kit;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className="shrink-0"
      aria-label={`${team.name} crest`}
    >
      {team.crestShape === 'shield' && (
        <path
          d="M6 5 H34 V20 C34 29 20 36 20 36 C20 36 6 29 6 20 Z"
          fill={primary}
          stroke={accent}
          strokeWidth="2.2"
        />
      )}
      {team.crestShape === 'diamond' && (
        <polygon
          points="20,3 37,20 20,37 3,20"
          fill={primary}
          stroke={accent}
          strokeWidth="2.2"
        />
      )}
      {team.crestShape === 'hexagon' && (
        <polygon
          points="20,3 35,11 35,29 20,37 5,29 5,11"
          fill={primary}
          stroke={accent}
          strokeWidth="2.2"
        />
      )}
      {team.crestShape === 'crest' && (
        <circle
          cx="20"
          cy="20"
          r="16.5"
          fill={primary}
          stroke={accent}
          strokeWidth="2.2"
        />
      )}
      <path d="M12 28 L28 12" stroke={secondary} strokeWidth="3.2" strokeLinecap="round" />
      <text
        x="20"
        y="24"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="10.5"
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
      >
        {team.shortName}
      </text>
    </svg>
  );
};
