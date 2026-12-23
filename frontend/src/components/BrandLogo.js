import React from 'react';

export const BrandLogo = ({ className = 'w-10 h-10', testId }) => (
  <img
    src="https://customer-assets-m6fa6gv7.emergentagent.net/job_libtrack-central/artifacts/74eb15e5754c5656_Gemini_Generated_Image_x8sbbux8sbbux8sb.webp"
    alt="Pinslib logo"
    width="512"
    height="512"
    data-testid={testId}
    className={`object-contain shrink-0 ${className}`}
  />
);
