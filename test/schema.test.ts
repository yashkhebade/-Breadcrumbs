import { describe, it, expect } from 'vitest';
import { trailSchema } from '../src/schema/trail.js';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Schema validation', () => {
  it('should validate the example trail fixture successfully', () => {
    const fixturePath = path.resolve(__dirname, 'fixtures/example-trail.json');
    const fixtureData = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    
    // This will throw if validation fails, satisfying the acceptance check
    const parsed = trailSchema.parse(fixtureData);
    
    expect(parsed.version).toBe("1.0");
    expect(parsed.breadcrumbs).toHaveLength(3);
  });
});
