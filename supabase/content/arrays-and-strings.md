## Learning objectives
- Relate an array's size to its valid indices.
- Traverse every element without crossing the array boundary.
- Explain how a C string ends and how it differs from a C++ string.
- Pass an array and its element count to a function.

## One name, several elements
An array stores a fixed number of elements of one type in contiguous storage. For five elements, the valid indices are 0 through 4. The element count is not itself a valid index. A loop with `i < count` visits every element exactly once; `i <= count` reads one element beyond the array.

C and built-in C++ arrays do not automatically check every subscript. Reading outside the bounds is undefined behavior: the program may appear to work, produce garbage, or fail. A successful test run cannot prove an out-of-bounds access safe.

### C example
```c
#include <stdio.h>
#include <stddef.h>

int sum_values(const int values[], size_t count) {
    int sum = 0;
    for (size_t i = 0; i < count; i++) sum += values[i];
    return sum;
}

int main(void) {
    int marks[] = {7, 9, 5, 8, 6};
    size_t count = sizeof marks / sizeof marks[0];
    char name[] = "Ada";
    printf("Sum: %d\n", sum_values(marks, count));
    printf("Name: %s; storage: %zu bytes\n", name, sizeof name);
    return 0;
}
```

The sum is 35. The string array stores four characters: `A`, `d`, `a` and the terminating `\0`. Functions that expect a C string look for this terminator. A character array without a terminator must not be passed as a string to `%s`.

Inside `sum_values`, the array parameter behaves as a pointer, so `sizeof values` cannot recover the original array's element count. Passing the count separately is part of the function's contract. Here all sums are small enough to fit in int; a general sum function also needs an overflow policy.

### C++ example
Use `std::array` when the size is fixed and `std::string` for ordinary text. They carry size information, which reduces the need to keep a separate count synchronized.

```cpp
#include <array>
#include <iostream>
#include <string>

int main() {
    std::array<int, 5> marks = {7, 9, 5, 8, 6};
    int sum = 0;
    for (int value : marks) sum += value;
    std::string name = "Ada";
    std::cout << "Sum: " << sum << '\n';
    std::cout << "Name: " << name << "; length: " << name.size() << '\n';
    return 0;
}
```

The range-based loop visits values without exposing an index. When an index is needed, use `i < marks.size()`. `marks.at(i)` checks the index and throws on an invalid one; `marks[i]` does not provide that checked-access contract. The string length counts its text characters here, not an extra C-string terminator.

> Contiguous storage makes indexed access efficient, but it does not make arbitrary indices valid. Size and valid input ranges are still part of every algorithm's contract.

## Key takeaways
- For count N, valid indices are 0 through N minus one.
- C string storage includes a terminating null character.
- C array parameters need a length contract; C++ containers expose their sizes.

## Check your understanding
Why is the C name array four bytes long even though the visible name has three characters? Which condition safely visits a five-element array?
