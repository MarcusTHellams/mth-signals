import {signal, computed, effect, batch, untrack} from '.'

// Import the functions and classes from index.ts
// Since we don't have exports, we'll need to copy the implementation or refactor
// For now, let's assume we'll refactor to export these functions

// Mock console.log for testing
const mockConsoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});

beforeEach(() => {
  mockConsoleLog.mockClear();
});

describe('Signal', () => {
  it('should create a signal with initial value', () => {
    const count = signal(5);
    expect(count.value).toBe(5);
  });

  it('should update signal value', () => {
    const count = signal(0);
    count.value = 10;
    expect(count.value).toBe(10);
  });

  it('should trigger effect when value changes', () => {
    const count = signal(0);
    let effectRunCount = 0;
    let lastValue = 0;

    effect(() => {
      effectRunCount++;
      lastValue = count.value;
    });

    expect(effectRunCount).toBe(1); // Initial run
    expect(lastValue).toBe(0);

    count.value = 5;
    expect(effectRunCount).toBe(2);
    expect(lastValue).toBe(5);
  });

  it('should not trigger effect when unsubscribed', () => {
    const count = signal(0);
    let effectRunCount = 0;

    effect(() => {
      effectRunCount++;
      count.value; // Access to establish dependency
    });

    expect(effectRunCount).toBe(1);

    count.unSub();
    count.value = 5;
    expect(effectRunCount).toBe(1); // Should not increase
  });
});

describe('Computed Signal', () => {
  it('should compute value based on dependencies', () => {
    const count = signal(5);
    const doubled = computed(() => count.value * 2);

    expect(doubled.value).toBe(10);
  });

  it('should recompute when dependencies change', () => {
    const count = signal(5);
    const doubled = computed(() => count.value * 2);

    expect(doubled.value).toBe(10);

    count.value = 10;
    expect(doubled.value).toBe(20);
  });

  it('should only compute when accessed (lazy evaluation)', () => {
    const count = signal(5);
    let computeCount = 0;

    const doubled = computed(() => {
      computeCount++;
      return count.value * 2;
    });

    expect(computeCount).toBe(0); // Not computed yet

    doubled.value; // First access
    expect(computeCount).toBe(1);

    doubled.value; // Second access should not recompute
    expect(computeCount).toBe(1);

    count.value = 10; // Change dependency
    doubled.value; // Should recompute
    expect(computeCount).toBe(2);
  });

  it('should work with chained computed signals', () => {
    const count = signal(2);
    const doubled = computed(() => count.value * 2);
    const quadrupled = computed(() => doubled.value * 2);

    expect(quadrupled.value).toBe(8);

    count.value = 3;
    expect(quadrupled.value).toBe(12);
  });

  it('should trigger effects that depend on it', () => {
    const count = signal(5);
    const doubled = computed(() => count.value * 2);
    let effectRunCount = 0;
    let lastValue = 0;

    effect(() => {
      effectRunCount++;
      lastValue = doubled.value;
    });

    expect(effectRunCount).toBe(1);
    expect(lastValue).toBe(10);

    count.value = 10;
    expect(effectRunCount).toBe(2);
    expect(lastValue).toBe(20);
  });
});

describe('Effect', () => {
  it('should run immediately when created', () => {
    let runCount = 0;

    effect(() => {
      runCount++;
    });

    expect(runCount).toBe(1);
  });

  it('should track multiple dependencies', () => {
    const a = signal(1);
    const b = signal(2);
    let sum = 0;
    let effectRunCount = 0;

    effect(() => {
      effectRunCount++;
      sum = a.value + b.value;
    });

    expect(effectRunCount).toBe(1);
    expect(sum).toBe(3);

    a.value = 5;
    expect(effectRunCount).toBe(2);
    expect(sum).toBe(7);

    b.value = 10;
    expect(effectRunCount).toBe(3);
    expect(sum).toBe(15);
  });
});

describe('Batch', () => {
  it('should batch multiple updates into single effect run', () => {
    const a = signal(1);
    const b = signal(2);
    let effectRunCount = 0;
    let lastSum = 0;

    effect(() => {
      effectRunCount++;
      lastSum = a.value + b.value;
    });

    expect(effectRunCount).toBe(1); // Initial run
    expect(lastSum).toBe(3);

    batch(() => {
      a.value = 10;
      b.value = 20;
    });

    expect(effectRunCount).toBe(2); // Only one additional run
    expect(lastSum).toBe(30);
  });

  it('should work with computed signals', () => {
    const firstName = signal('John');
    const lastName = signal('Doe');
    const fullName = computed(() => `${firstName.value} ${lastName.value}`);
    let effectRunCount = 0;
    let lastFullName = '';

    effect(() => {
      effectRunCount++;
      lastFullName = fullName.value;
    });

    expect(effectRunCount).toBe(1);
    expect(lastFullName).toBe('John Doe');

    batch(() => {
      firstName.value = 'Jane';
      lastName.value = 'Smith';
    });

    expect(effectRunCount).toBe(2); // Only one additional run
    expect(lastFullName).toBe('Jane Smith');
  });

  it('should handle nested dependencies in batch', () => {
    const count = signal(1);
    const doubled = computed(() => count.value * 2);
    const quadrupled = computed(() => doubled.value * 2);
    let effectRunCount = 0;
    let lastValue = 0;

    effect(() => {
      effectRunCount++;
      lastValue = quadrupled.value;
    });

    expect(effectRunCount).toBe(1);
    expect(lastValue).toBe(4);

    batch(() => {
      count.value = 5;
    });

    expect(effectRunCount).toBe(2); // Only one additional run
    expect(lastValue).toBe(20);
  });
});

describe('Untrack', () => {
  it('should access signal value without creating dependency', () => {
    const a = signal(1);
    const b = signal(2);
    let effectRunCount = 0;
    let lastValues: [number, number] = [0, 0];

    effect(() => {
      effectRunCount++;
      lastValues = [a.value, untrack(() => b.value)];
    });

    expect(effectRunCount).toBe(1);
    expect(lastValues).toEqual([1, 2]);

    // Changing 'a' should trigger effect
    a.value = 10;
    expect(effectRunCount).toBe(2);
    expect(lastValues).toEqual([10, 2]);

    // Changing 'b' should NOT trigger effect because it's untracked
    b.value = 20;
    expect(effectRunCount).toBe(2); // Should remain 2
    expect(lastValues).toEqual([10, 2]); // Should remain same

    // But if we access the effect manually, it should see the new 'b' value
    effect(() => {
      lastValues = [a.value, untrack(() => b.value)];
    });
    expect(lastValues).toEqual([10, 20]);
  });

  it('should work with computed signals', () => {
    const count = signal(5);
    const doubled = computed(() => count.value * 2);
    let effectRunCount = 0;
    let lastValue = 0;

    effect(() => {
      effectRunCount++;
      lastValue = untrack(() => doubled.value);
    });

    expect(effectRunCount).toBe(1);
    expect(lastValue).toBe(10);

    // Changing count should not trigger effect because doubled is untracked
    count.value = 10;
    expect(effectRunCount).toBe(1);
    expect(lastValue).toBe(10); // Should remain same
  });
});

describe('Integration Tests', () => {
  it('should handle complex dependency chains', () => {
    const firstName = signal('John');
    const lastName = signal('Doe');
    const age = signal(30);
    
    const fullName = computed(() => `${firstName.value} ${lastName.value}`);
    const greeting = computed(() => `Hello, ${fullName.value}!`);
    
    let effectRunCount = 0;
    let lastGreeting = '';
    let lastAge = 0;

    effect(() => {
      effectRunCount++;
      lastGreeting = greeting.value;
      lastAge = untrack(() => age.value); // Age is untracked
    });

    expect(effectRunCount).toBe(1);
    expect(lastGreeting).toBe('Hello, John Doe!');
    expect(lastAge).toBe(30);

    // Batch update firstName and lastName
    batch(() => {
      firstName.value = 'Jane';
      lastName.value = 'Smith';
      age.value = 25; // This won't trigger effect due to untrack
    });

    expect(effectRunCount).toBe(2); // Only one additional run
    expect(lastGreeting).toBe('Hello, Jane Smith!');

    // Direct age change should not trigger effect
    age.value = 35;
    expect(effectRunCount).toBe(2);
    expect(lastAge).toBe(25);
  });

  it('should prevent infinite loops in computed signals', () => {
    const count = signal(1);
    let computeCount = 0;

    const computed1 = computed(() => {
      computeCount++;
      return count.value * 2;
    });

    const computed2 = computed(() => {
      return computed1.value + 1;
    });

    let effectRunCount = 0;
    effect(() => {
      effectRunCount++;
      computed2.value; // Access to establish dependency
    });

    expect(effectRunCount).toBe(1);
    expect(computeCount).toBe(1);

    count.value = 5;
    expect(effectRunCount).toBe(2);
    expect(computeCount).toBe(2); // Should only compute once more, not infinite
  });

  it('should handle unsubscribing', () => {
    const count = signal(0);
    const doubled = computed(() => count.value * 2);
    let effectRunCount = 0;

    effect(() => {
      effectRunCount++;
      doubled.value;
    });

    expect(effectRunCount).toBe(1);

    count.value = 5;
    expect(effectRunCount).toBe(2);

    // Unsubscribe
    count.unSub();
    doubled.unSub();

    count.value = 10;
    expect(effectRunCount).toBe(2); // Should not increase
  });
});