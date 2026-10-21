const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
import animate from 'tailwindcss-animate';
/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        bg: v('bg'), surface: v('surface'), 'surface-2': v('surface-2'), border: v('border'), 'border-strong': v('border-strong'),
        fg: v('fg'), muted: v('muted'), subtle: v('subtle'),
        brand: { DEFAULT: v('brand'), fg: v('brand-fg'), soft: v('brand-soft'), strong: v('brand-strong') },
        ok: { DEFAULT: v('ok'), soft: v('ok-soft') }, warn: { DEFAULT: v('warn'), soft: v('warn-soft') },
        bad: { DEFAULT: v('bad'), soft: v('bad-soft') }, info: { DEFAULT: v('info'), soft: v('info-soft') },
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
      boxShadow: { card: '0 1px 2px rgb(var(--shadow) / 0.06), 0 1px 3px rgb(var(--shadow) / 0.05)', pop: '0 10px 30px -8px rgb(var(--shadow) / 0.25), 0 4px 10px rgb(var(--shadow) / 0.08)' },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'slide-in': { from: { transform: 'translateX(24px)', opacity: 0 }, to: { transform: 'none', opacity: 1 } },
        'pop-in': { from: { transform: 'scale(.97) translateY(4px)', opacity: 0 }, to: { transform: 'none', opacity: 1 } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: { 'fade-in': 'fade-in .15s ease-out', 'slide-in': 'slide-in .2s ease-out', 'pop-in': 'pop-in .15s ease-out' },
    },
  },
  plugins: [animate],
};
