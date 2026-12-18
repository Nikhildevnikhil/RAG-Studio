import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        slate: colors.zinc,
        canvas: 'var(--bg-canvas)',
        shell: 'var(--bg-shell)',
        surface: 'var(--bg-surface)',
        raised: 'var(--bg-surface-elevated)',
        'surface-hover': 'var(--bg-surface-hover)',
        hairline: 'var(--border-subtle)',
        'hairline-strong': 'var(--border-default)',
        ink: 'var(--text-primary)',
        'ink-secondary': 'var(--text-secondary)',
        'ink-muted': 'var(--text-muted)',
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          soft: 'var(--accent-soft)',
          border: 'var(--accent-border)',
          ink: 'var(--accent-ink)',
        },
        positive: 'var(--semantic-positive)',
        negative: 'var(--semantic-negative)',
        warning: 'var(--semantic-warning)',
      },
      fontFamily: {
        sans: ['"Geist"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      boxShadow: {
        'surface-light': '0 1px 2px rgba(0, 0, 0, 0.05)',
        'float-light': '0 8px 24px rgba(0, 0, 0, 0.08)',
        'inset-top': 'inset 0 1px 0 rgba(255, 255, 255, 0.10)',
      },
    },
  },
  plugins: [],
};
