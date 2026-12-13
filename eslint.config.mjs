import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'public/**/*', 'shared/**/*', 'worker/**/*', 'server.ts'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
