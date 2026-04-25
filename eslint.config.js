import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';
import tsParser from '@typescript-eslint/parser';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*']
  },
  {
    files: ['*.rules'],
    languageOptions: {
      parser: tsParser,
    },
    plugins: {
      'firebase-security-rules': firebaseRulesPlugin
    }
  },
  ...firebaseRulesPlugin.configs['flat/recommended']
]
