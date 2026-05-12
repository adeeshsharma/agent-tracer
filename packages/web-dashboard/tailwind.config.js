/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Midnight Observatory theme - deep blue-black with electric cyan
        space: {
          0: '#0a0d14',
          1: '#0f1219',
          2: '#161b25',
          3: '#1c2231',
          4: '#242b3d',
          5: '#2c3549',
        },
        cyan: {
          DEFAULT: '#00d4ff',
          light: '#33ddff',
          dim: '#00a8cc',
          glow: 'rgba(0, 212, 255, 0.15)',
          intense: 'rgba(0, 212, 255, 0.4)',
        },
        signal: {
          green: '#00e676',
          amber: '#ffb020',
          rose: '#ff3b6b',
          blue: '#3b82f6',
        },
        text: {
          bright: '#e8ecf0',
          primary: '#c8d0dc',
          secondary: '#8b9db5',
          muted: '#4a5568',
          faint: '#2d3748',
        },
        border: {
          subtle: 'rgba(255, 255, 255, 0.06)',
          default: 'rgba(255, 255, 255, 0.1)',
          strong: 'rgba(255, 255, 255, 0.15)',
        },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'glow-cyan': '0 0 20px rgba(0, 212, 255, 0.3), 0 0 40px rgba(0, 212, 255, 0.1)',
        'glow-cyan-sm': '0 0 10px rgba(0, 212, 255, 0.25)',
        'glow-green': '0 0 20px rgba(0, 230, 118, 0.3)',
        'glow-rose': '0 0 20px rgba(255, 59, 107, 0.3)',
        'glow-amber': '0 0 20px rgba(255, 176, 32, 0.3)',
        'panel': '0 4px 24px rgba(0, 0, 0, 0.4), 0 1px 2px rgba(0, 0, 0, 0.3)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.35s ease-out',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'signal-ping': 'signalPing 1.5s ease-out infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        pulseGlow: { '0%, 100%': { boxShadow: '0 0 20px rgba(0, 212, 255, 0.3)' }, '50%': { boxShadow: '0 0 30px rgba(0, 212, 255, 0.5)' } },
        signalPing: { '0%': { transform: 'scale(1)', opacity: '1' }, '100%': { transform: 'scale(1.8)', opacity: '0' } },
      },
      backgroundImage: {
        'grid-pattern': 'linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)',
      },
    },
  },
  plugins: [],
};