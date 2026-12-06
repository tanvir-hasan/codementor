## Learning objectives
- Identify the entry point and statements in a C or C++ program.
- Choose an integer or floating-point type for a small calculation.
- Read input only when conversion succeeds.
- Explain why integer division can lose a fractional part.

## From source to a running program
A source file describes instructions, but a processor does not directly execute that text. A compiler checks syntax and translates the program; linking combines the compiled code with required library code. An executable then reads input, performs calculations and produces output. A syntax error prevents compilation. A program that compiles can still calculate the wrong answer.

Both examples below begin execution in `main`. Braces group its statements; semicolons end most statements. The include line makes declarations from a standard library available. C uses `stdio.h` for formatted input/output; C++ uses `iostream` for streams. These are two language-specific interfaces, not interchangeable spellings.

## Values and expressions
An `int` stores whole numbers. A `double` represents floating-point values approximately. Naming a variable gives a value a role: `total` communicates more than an unexplained number. Initialize a variable before reading it, and choose names for what values mean rather than where they happen to appear.

If both operands of `/` are integers, division discards the fractional part: `7 / 2` is `3`. In `total / 2.0`, one operand is floating-point, so the result can represent `3.5`. Conversion changes the kind of calculation; it does not repair an incorrect formula.

### C example
This program reads two small nonnegative marks and reports their mean. `scanf` returns the number of successful conversions. The early return prevents the program from using invalid input.

```c
#include <stdio.h>

int main(void) {
    int first = 0, second = 0;
    if (scanf("%d %d", &first, &second) != 2) {
        return 1;
    }
    if (first < 0 || first > 100 || second < 0 || second > 100) {
        return 1;
    }
    int total = first + second;
    double mean = total / 2.0;
    printf("Mean: %.1f\n", mean);
    return 0;
}
```

### C++ example
The stream condition checks whether extraction succeeded. The computation has the same meaning as in C; only the input/output interface differs.

```cpp
#include <iostream>
#include <iomanip>

int main() {
    int first = 0, second = 0;
    if (!(std::cin >> first >> second)) return 1;
    if (first < 0 || first > 100 || second < 0 || second > 100) return 1;
    int total = first + second;
    double mean = total / 2.0;
    std::cout << "Mean: " << std::fixed << std::setprecision(1)
              << mean << '\n';
    return 0;
}
```

## Trace an example
For input `7 8`, the two stored integers are 7 and 8, the total is 15, and the mean is 7.5. Replacing `2.0` with `2` produces an integer result of 7 before that result is converted to `double`. Predicting intermediate values exposes this error earlier than staring only at the final output.

> These input examples assume tokens are representable as int. Production C input parsing needs additional range handling for arbitrarily large numeric text. The 0–100 checks also keep this example's addition within range.

## Key takeaways
- Compilation success checks language rules, not the intended calculation.
- Initialize values and verify input before using it.
- Operand types affect arithmetic; display formatting does not change the calculation.

## Check your understanding
Without running either example, predict the mean for `3 4`. Then explain which expression would change if marks could contain fractional values.
