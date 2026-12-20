import React, { useState } from 'react';

const APP_ICON_URL = '/src/assets/images/lk_app_icon_1797807759673.jpg';

interface BrandMarkProps {
  compact?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ compact = false }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      {!imgError ? (
        <img
          src={APP_ICON_URL}
          alt="Logo LK Manage"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-9 w-9 rounded-xl object-cover ring-1 ring-slate-900/10 dark:ring-white/15 shrink-0"
        />
      ) : (
        <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#0E2A5C] to-[#061329] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
          LK
        </div>
      )}
      {!compact && (
        <span className="font-display text-[17px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
          LK Manage
        </span>
      )}
    </div>
  );
};
