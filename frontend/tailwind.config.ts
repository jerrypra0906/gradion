import type { Config } from 'tailwindcss';

import { stitchColors } from './src/lib/stitch-design';



const config: Config = {

  safelist: [
    {
      pattern:
        /^(bg|text|border|ring|shadow)-gradion-(navy|teal|teal-hover|teal-strong|teal-strong-hover|gold|grey|cream)(\/\d+)?$/,
    },
    {
      pattern:
        /^(hover|focus):(bg|text|border|ring)-gradion-(navy|teal|teal-hover|teal-strong|teal-strong-hover)(\/\d+)?$/,
    },
  ],

  content: [

    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',

    './src/components/**/*.{js,ts,jsx,tsx,mdx}',

    './src/app/**/*.{js,ts,jsx,tsx,mdx}',

  ],

  theme: {

    extend: {

      colors: {

        background: 'var(--background)',

        foreground: 'var(--foreground)',

        gradion: {

          navy: stitchColors.navy,

          teal: stitchColors.teal,

          'teal-hover': stitchColors.tealHover,

          'teal-strong': stitchColors.tealStrong,

          'teal-strong-hover': stitchColors.tealStrongHover,


          gold: stitchColors.gold,

          grey: stitchColors.grey,

          cream: stitchColors.cream,

        },

        navy: {

          DEFAULT: stitchColors.navy,

          950: '#0f1a2e',

          900: stitchColors.navy,

          800: '#243a5e',

          700: '#2e4a72',

        },

        teal: {

          DEFAULT: stitchColors.teal,

          300: '#5EEAD4',

          400: stitchColors.teal,

          500: stitchColors.tealHover,

          600: '#008f7f',

        },

        /** Parent-app design tokens (Gradion UX revamp, Nov 2026). */
        g: {
          navy: '#152354',
          'navy-soft': '#C9D2EA',
          ink: '#152354',
          body: '#3F4A63',
          mut: '#5B6478',
          line: '#E3E8F0',
          bg: '#F6F8FB',
          teal: '#2BBFAB',
          'teal-ink': '#0E6B62',
          'teal-bg': '#E8FAF8',
          amber: '#F5A623',
          'amber-hover': '#E3961A',
          'amber-bg': '#FFF6E6',
          'amber-ink': '#8A5A00',
          danger: '#8A3B00',
          gray: '#EEF1F6',
          'gray-ink': '#4F5B7A',
        },

        cream: {

          50: stitchColors.cream,

          100: '#F5EFE6',

        },

      },

      fontFamily: {

        montserrat: ['var(--font-display)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],

      },

    },

  },

  plugins: [],

};

export default config;


