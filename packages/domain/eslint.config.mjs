import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-restricted-imports': [
        'error',
        {
          patterns: ['react', 'react-native', 'expo', 'expo-*'],
          paths: [
            {
              name: 'react',
              message: 'packages/domain must remain free of React/Expo code.',
            },
          ],
        },
      ],
    },
  },
);
