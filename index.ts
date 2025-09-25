let effectFn: (() => void) | null = null;
let isBatching = false;
let isExecutingBatch = false;
let executedInCurrentBatch = new Set<() => void>();
const batchedCallbacks = new Set<() => void>();

// WeakRef registry for automatic cleanup
const activeEffects = new Set<WeakRef<() => void>>();
const cleanupRegistry = new FinalizationRegistry<Set<() => void>>((subs) => {
  // This will run when an effect is garbage collected
  for (const effectRef of activeEffects) {
    const effect = effectRef.deref();
    if (!effect) {
      activeEffects.delete(effectRef);
    } else {
      subs.delete(effect);
    }
  }
});

export class ComputedSignal<T> {
  #value: T | undefined;
  #callback: () => T;
  #isStale = true;
  #effectFn: () => void;
  #isComputing = false;

  constructor(callback: () => T) {
    this.#callback = callback;
    // Create a single, stable effect function for this computed signal
    this.#effectFn = () => {
      if (!this.#isComputing && this.#isStale === false) {
        this.#isStale = true;
        // Early return if no subscribers
        if (this.#subs.size === 0) {
          return;
        }
        // Notify subscribers when dependencies change
        this.#subs.forEach((sub) => {
          if (isBatching) {
            batchedCallbacks.add(sub);
          } else {
            sub();
          }
        });
      }
    };
  }

  readonly #subs = new Set<() => void>();

  get value() {
    // Track this computed signal as a dependency for current effect
    if (effectFn) {
      this.#subs.add(effectFn);
      // Register for automatic cleanup
      const effectRef = new WeakRef(effectFn);
      activeEffects.add(effectRef);
      cleanupRegistry.register(effectFn, this.#subs);
    }

    if (this.#isStale) {
      this.#isComputing = true;
      const prevEffectFn = effectFn;
      effectFn = this.#effectFn;

      this.#value = this.#callback();

      effectFn = prevEffectFn;
      this.#isStale = false;
      this.#isComputing = false;
    }

    return this.#value!;
  }

  unSub = () => {
    this.#subs.forEach((sub) => {
      this.#subs.delete(sub);
    });
    this.#subs.clear();
  };
}

export class Signal<T> {
  #value: T;
  constructor(value: T) {
    this.#value = value;
  }

  readonly #subs = new Set<() => void>();

  get value() {
    if (effectFn) {
      this.#subs.add(effectFn);
      // Register for automatic cleanup
      const effectRef = new WeakRef(effectFn);
      activeEffects.add(effectRef);
      cleanupRegistry.register(effectFn, this.#subs);
    }
    return this.#value;
  }
  set value(newValue: T) {
    // Early return if value hasn't changed
    if (Object.is(this.#value, newValue)) {
      return;
    }

    this.#value = newValue;

    // Early return if no subscribers
    if (this.#subs.size === 0) {
      return;
    }

    if (isBatching && !isExecutingBatch) {
      this.#subs.forEach((sub) => batchedCallbacks.add(sub));
    } else {
      this.#subs.forEach((sub) => sub());
    }
  }

  unSub = () => {
    this.#subs.forEach((sub) => {
      this.#subs.delete(sub);
    });
    this.#subs.clear();
  };
}

export const signal = <T>(value: T) => {
  return new Signal(value);
};

export const computed = <T>(callback: () => T) => {
  return new ComputedSignal(callback);
};

export const effect = (callback: () => void) => {
  effectFn = callback;
  callback();
  effectFn = null;
};

export const batch = (callback: () => void) => {
  if (isBatching) {
    // If already batching, just run the callback
    callback();
    return;
  }

  executedInCurrentBatch.clear();
  isBatching = true;
  callback();
  isBatching = false;
  isExecutingBatch = true;

  // Execute batched callbacks in waves to handle cascading updates
  while (batchedCallbacks.size > 0) {
    // Use iterator to avoid array allocation
    const callbacksToExecute = new Set(batchedCallbacks);
    batchedCallbacks.clear();

    for (const sub of callbacksToExecute) {
      if (!executedInCurrentBatch.has(sub)) {
        executedInCurrentBatch.add(sub);
        sub();
      }
    }
  }

  isExecutingBatch = false;
  executedInCurrentBatch.clear();
};

export const untrack = <T>(callback: () => T): T => {
  const prevEffectFn = effectFn;
  effectFn = null;
  const result = callback();
  effectFn = prevEffectFn;
  return result;
};