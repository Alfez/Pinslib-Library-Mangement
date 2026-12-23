import React from 'react';
import { Star } from 'lucide-react';

export const Stars = ({ value = 0, size = 'w-4 h-4', onSelect }) => (
  <span className="inline-flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        data-testid={onSelect ? `star-${n}` : undefined}
        onClick={onSelect ? () => onSelect(n) : undefined}
        className={`${size} ${onSelect ? 'cursor-pointer' : ''} ${
          n <= Math.round(value) ? 'text-amber-500 fill-amber-500' : 'text-[#D6CFBF]'
        }`}
      />
    ))}
  </span>
);

export default Stars;
