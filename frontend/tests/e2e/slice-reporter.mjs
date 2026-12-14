import { basename } from 'node:path';
import { loadDelivery } from '../../../scripts/ci/slices.mjs';

export default class SliceReporter {
  #passed = new Set();

  onTestEnd(test, result) {
    if (result.status === 'passed' && test.expectedStatus === 'passed' &&
        test.parent.project()?.name === 'workspace-chromium') {
      this.#passed.add(basename(test.location.file, '.spec.mjs'));
    }
  }

  onEnd() {
    if (process.env.SHELTER_OS_TEST_DEMO_ONLY === '1') return;
    const { implemented } = loadDelivery();
    const missing = [...implemented.keys()].filter(id => !this.#passed.has(id));
    if (missing.length) {
      console.error(`No passing workspace browser case for: ${missing.join(', ')}`);
      return { status: 'failed' };
    }
  }
}
