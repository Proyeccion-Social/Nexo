// R072: la interfaz nombra «créditos sin registrar» a las asignaturas con 0 créditos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creditsText } from '../public/app/ui.js';

test('R072: creditsText distingue los créditos sin registrar', () => {
  assert.equal(creditsText(0), 'créditos sin registrar');
  assert.equal(creditsText(3), '3 créditos');
});
