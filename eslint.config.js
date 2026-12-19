import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const NATIVE_HTML_TAGS = [
  'div',
  'span',
  'p',
  'a',
  'button',
  'input',
  'select',
  'option',
  'textarea',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'section',
  'header',
  'footer',
  'main',
  'aside',
  'nav',
  'form',
  'label',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'img',
  'svg',
  'path',
  'circle',
  'rect',
  'line',
  'polygon',
  'polyline',
  'small',
  'strong',
  'em',
  'kbd',
  'pre',
  'code',
];

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'src-tauri/**',
      'design-reference/**',
      'Shieldly – Adblocker Desktop App-project/**',
      'visual-diff-output/**',
      'release/**',
      'node_modules/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
    },
    settings: {
      react: {
        version: '19.1',
      },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react/forbid-elements': [
        'error',
        {
          forbid: NATIVE_HTML_TAGS.map((element) => ({
            element,
            message: `Gunakan custom element dari @/ui alih-alih tag native <${element}>.`,
          })),
        },
      ],
      'react/forbid-dom-props': [
        'error',
        {
          forbid: [
            {
              propName: 'style',
              message: 'Gunakan utility class Tailwind CSS 4 alih-alih prop style={{}}.',
            },
          ],
        },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['src/ui/primitives/**/*.{ts,tsx}'],
    rules: {
      'react/forbid-elements': 'off',
      'react/forbid-dom-props': 'off',
    },
  },
  {
    files: ['extension/**/*.js'],
    languageOptions: {
      globals: {
        chrome: 'readonly',
        browser: 'readonly',
        document: 'readonly',
        window: 'readonly',
      },
    },
  },
);
