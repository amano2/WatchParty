/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0b0a10',
        ink: '#f2eefb',
        'ink-muted': '#a79fbd',
        accent: '#8b7cff',
        ok: '#4fd1a5',
        warn: '#f2c14e',
        err: '#ff6b81',
      },
      borderRadius: {
        panel: '16px',
        btn: '12px',
      },
    },
  },
  plugins: [],
};
