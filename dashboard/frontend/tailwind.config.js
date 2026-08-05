/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        base: '#0F172A',
        surface: '#1E293B',
        surface2: '#243349',
        border: '#334155',
        primary: '#3B82F6',
        'primary-hover': '#2563EB',
        buy: '#22C55E',
        sell: '#EF4444',
        warning: '#F59E0B',
        muted: '#94A3B8',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      borderRadius: {
        card: '16px',
      },
      boxShadow: {
        card: '0 8px 24px rgba(0, 0, 0, 0.25)',
        cardHover: '0 16px 40px rgba(0, 0, 0, 0.35)',
        glow: '0 0 20px rgba(59, 130, 246, 0.25)',
      },
      animation: {
        'fade-in': 'fadeIn 0.4s ease-out',
        'pulse-slow': 'pulse 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
