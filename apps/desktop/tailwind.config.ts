import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        'surface-2': 'var(--color-surface-2)',
        border: 'var(--color-border)',
        accent: 'var(--color-accent)',
        'accent-blue': 'var(--color-accent-blue)',
        'accent-violet': 'var(--color-accent-violet)',
        error: 'var(--color-error)',
        success: 'var(--color-success)',
        text: 'var(--color-text)',
        'text-muted': 'var(--color-text-muted)',
      },
    },
  },
  plugins: [],
} satisfies Config;
