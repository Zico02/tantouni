import { useId } from 'react';

// Small round-cornered flags for the language menu (emoji flags don't show on Windows).
// Arabic uses the Moroccan flag, the site's home.
export default function Flag({ code }: { code: string }) {
  const id = `flag-${useId().replace(/:/g, '')}`;
  const body = (() => {
    switch (code) {
      case 'fr':
        return (<><rect width="30" height="20" fill="#fff" /><rect width="10" height="20" fill="#0055a4" /><rect x="20" width="10" height="20" fill="#ef4135" /></>);
      case 'en':
        return (
          <>
            <rect width="30" height="20" fill="#012169" />
            <path d="M0 0l30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
            <path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.6" />
            <path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" />
            <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.4" />
          </>
        );
      case 'ar':
        return (
          <>
            <rect width="30" height="20" fill="#c1272d" />
            <path d="M15 5.2l2.82 8.68-7.38-5.36h9.12l-7.38 5.36z" fill="none" stroke="#006233" strokeWidth="1" strokeLinejoin="round" />
          </>
        );
      case 'es':
        return (<><rect width="30" height="20" fill="#aa151b" /><rect y="5" width="30" height="10" fill="#f1bf00" /></>);
      case 'it':
        return (<><rect width="30" height="20" fill="#fff" /><rect width="10" height="20" fill="#009246" /><rect x="20" width="10" height="20" fill="#ce2b37" /></>);
      default:
        return null;
    }
  })();
  return (
    <svg className="flag" viewBox="0 0 30 20" width="22" height="15" aria-hidden>
      <defs><clipPath id={id}><rect width="30" height="20" rx="3" /></clipPath></defs>
      <g clipPath={`url(#${id})`}>{body}</g>
    </svg>
  );
}
