## Learning objectives
- Translate a rule into a condition using comparisons and logical operators.
- Distinguish assignment from equality testing.
- Trace a loop's initialization, condition, body and update.
- Recognize an off-by-one error and an infinite loop.

## Making a decision
An `if` statement selects a path. For a mark to be valid, it must be at least zero and at most 100: `mark >= 0 && mark <= 100`. The logical AND requires both conditions. To reject a mark outside the range, use `mark < 0 || mark > 100`; logical OR requires at least one condition.

Use `==` to compare values and `=` to assign. The expression `mark = 50` changes a variable. Inside a condition it can also be treated as true because 50 is nonzero. Braces make the intended group of statements visible even when a branch initially has only one statement.

## Repeating a calculation
Suppose we want the sum of even integers from 1 through a limit. A `for` loop initializes a counter once, checks its condition before each iteration, executes the body when the condition is true, and then performs its update. The sum begins at zero because it represents no terms processed yet.

### C example
```c
#include <stdio.h>

int main(void) {
    int limit = 0;
    if (scanf("%d", &limit) != 1 || limit < 0 || limit > 1000) return 1;
    long sum = 0;
    for (int number = 1; number <= limit; number++) {
        if (number % 2 == 0) {
            sum += number;
        }
    }
    printf("%ld\n", sum);
    return 0;
}
```

The remainder operator `%` gives zero when an integer is divisible by 2. A `long` holds this bounded example's sum even on systems with a small `int` range. For limit 6, the selected terms are 2, 4 and 6; the sum is 12.

### C++ example
This version uses a `while` loop. Initialization and update are separate statements, so forgetting the update is an especially visible source of an infinite loop.

```cpp
#include <iostream>

int main() {
    int limit = 0;
    if (!(std::cin >> limit) || limit < 0 || limit > 1000) return 1;
    int number = 1;
    long sum = 0;
    while (number <= limit) {
        if (number % 2 == 0) sum += number;
        number++;
    }
    std::cout << sum << '\n';
    return 0;
}
```

## Reason about boundaries
For limit zero, the loop body executes zero times and the answer stays zero. For limit one, one iteration executes but adds nothing. For an even limit, changing `<=` to `<` omits the final even term. These small boundary examples are often more informative than a large random input.

Before each iteration, `sum` equals the sum of even numbers smaller than `number`. This statement is a loop invariant: initialization makes it true, one iteration preserves it, and the stopping condition connects it to the desired answer. You do not need a formal proof to benefit from writing this sentence.

> A loop must make progress toward a false condition. Avoid changing a counter in several branches unless you can explain how every path reaches the update.

## Key takeaways
- Conditions express rules precisely; comparisons and assignment have different jobs.
- Trace the update as well as the body when investigating a loop.
- Check zero iterations and the final allowed value to catch boundary errors.

## Check your understanding
Predict the output for limits 0, 1, 2 and 5. Explain why moving `number++` inside only the even-number branch breaks the while loop.
