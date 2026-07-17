import { describe, it, expect } from 'vitest';
import { createTrail, addBreadcrumb, updateBreadcrumbStatus } from '../src/engine/mutations.js';
import { renderMarkdown, buildHandoff } from '../src/engine/render.js';

describe('Engine Mutations', () => {
  it('should create a valid trail', () => {
    const trail = createTrail("Test objective");
    expect(trail.objective).toBe("Test objective");
    expect(trail.breadcrumbs).toHaveLength(0);
    expect(trail.status).toBe("active");
  });

  it('should add a breadcrumb successfully', () => {
    let trail = createTrail("Test objective");
    trail = addBreadcrumb(trail, {
      type: "fact",
      content: "This is a fact",
    });
    
    expect(trail.breadcrumbs).toHaveLength(1);
    expect(trail.breadcrumbs[0].type).toBe("fact");
    expect(trail.breadcrumbs[0].content).toBe("This is a fact");
  });

  it('should throw when adding an assumption without confidence', () => {
    const trail = createTrail("Test objective");
    expect(() => {
      addBreadcrumb(trail, {
        type: "assumption",
        content: "This is an assumption without confidence",
      });
    }).toThrow();
  });

  it('should resolve a breadcrumb successfully', () => {
    let trail = createTrail("Test objective");
    trail = addBreadcrumb(trail, {
      type: "fact",
      content: "This is a fact",
    });
    const id = trail.breadcrumbs[0].id;
    
    trail = updateBreadcrumbStatus(trail, id, "resolved");
    expect(trail.breadcrumbs[0].status).toBe("resolved");
  });

  it('should throw when resolving a non-existent breadcrumb', () => {
    const trail = createTrail("Test objective");
    expect(() => {
      updateBreadcrumbStatus(trail, "invalid-id", "resolved");
    }).toThrow();
  });
});

describe('Engine Render', () => {
  it('should correctly build handoff text', () => {
    let trail = createTrail("Test objective");
    trail = addBreadcrumb(trail, {
      type: "fact",
      content: "Fact 1",
    });
    const handoff = buildHandoff(trail);
    expect(handoff).toContain("OBJECTIVE: Test objective");
    expect(handoff).toContain("FACTS:");
    expect(handoff).toContain("Fact 1");
  });

  it('should generate markdown correctly including resolved items in details', () => {
    let trail = createTrail("Test objective");
    trail = addBreadcrumb(trail, {
      type: "fact",
      content: "Fact 1",
    });
    const id = trail.breadcrumbs[0].id;
    trail = updateBreadcrumbStatus(trail, id, "resolved");
    
    const md = renderMarkdown(trail);
    expect(md).toContain("<details>");
    expect(md).toContain("<summary>Resolved / Superseded / Falsified (1)</summary>");
    expect(md).toContain("Fact 1");
  });
});
