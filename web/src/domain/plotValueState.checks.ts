import assert from 'node:assert/strict';
import test from 'node:test';
import { issueDescription, valueIssue } from './plotValueState';
import { createSyntheticExampleProject, measurementSeries } from './webviewData';

const project = createSyntheticExampleProject();
const rows = project.measurements.filter(row => row.metric === 'Example recovery');

test('A measured zero remains plottable while absent records remain missing', () => {
  const [zero] = measurementSeries(project.candidates, rows);
  assert.equal(zero.value?.mean, 0);
  assert.equal(valueIssue(zero, 'candidate'), null);
  const [missing] = measurementSeries(project.candidates, []);
  assert.equal(valueIssue(missing, 'candidate'), 'missing');
  assert.equal(valueIssue(undefined, 'candidate'), 'missing');
  assert.equal(issueDescription('missing', 'Recovery'), 'No data available for Recovery');
});

test('Ungrouped readings remain individual observations and cannot become a candidate mean', () => {
  const [candidate] = measurementSeries(project.candidates, [rows[0], { ...rows[0], id: 'second', value: 2 }]);
  assert.equal(valueIssue(candidate, 'individual'), null);
  assert.equal(valueIssue(candidate, 'candidate'), 'ambiguous');
  assert.equal(valueIssue(candidate, 'summary'), 'no summary');
});

test('A supplied summary cannot be drawn as an individual reading', () => {
  const [candidate] = measurementSeries(project.candidates, [{ ...rows[0], statistic: 'Mean', n: 3 }]);
  assert.equal(valueIssue(candidate, 'individual'), 'no individual readings');
  assert.equal(valueIssue(candidate, 'summary'), null);
});
