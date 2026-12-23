import React from 'react';
import { MoreHorizontal } from 'lucide-react';

export const BottomTabBar = ({ items, active, onSelect, onMore, moreActive, testPrefix, accent = '#C2410C' }) => (
  <nav data-testid={`${testPrefix}-bottom-nav`} aria-label="Main sections"
    className="lg:hidden fixed inset-x-0 bottom-0 z-50 bg-white/95 backdrop-blur-md border-t border-[#E7E2D7] pb-[env(safe-area-inset-bottom)]">
    <div className="flex items-stretch justify-around max-w-xl mx-auto">
      {items.map((item) => {
        const on = item.id === active;
        return (
          <button key={item.id} data-testid={`${testPrefix}-bottom-${item.id}`} onClick={() => onSelect(item.id)}
            className="relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-[10px] font-semibold transition-colors"
            style={{ color: on ? accent : '#8C8373' }} aria-current={on ? 'page' : undefined}>
            <span className={`flex items-center justify-center h-7 w-12 rounded-full transition-colors [&>svg]:w-5 [&>svg]:h-5 ${on ? 'bg-[#F5F0E6]' : ''}`}>{item.icon}</span>
            <span className="truncate max-w-[72px]">{item.short || item.name}</span>
            {item.badge > 0 && (
              <span className="absolute top-1 left-1/2 ml-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">{item.badge}</span>
            )}
          </button>
        );
      })}
      {onMore && (
        <button data-testid={`${testPrefix}-bottom-more`} onClick={onMore}
          className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-[10px] font-semibold"
          style={{ color: moreActive ? accent : '#8C8373' }}>
          <span className={`flex items-center justify-center h-7 w-12 rounded-full ${moreActive ? 'bg-[#F5F0E6]' : ''}`}><MoreHorizontal className="w-5 h-5" /></span>
          <span>More</span>
        </button>
      )}
    </div>
  </nav>
);
