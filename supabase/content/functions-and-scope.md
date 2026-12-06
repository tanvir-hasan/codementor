## Learning objectives
- Describe a function using its inputs, result and preconditions.
- Distinguish parameters from arguments and local variables.
- Explain pass-by-value in C and C++.
- Use a returned result rather than relying on hidden shared state.

## Give one calculation a name
A function groups a coherent operation behind a name. Its signature describes parameter types and the return type. A call supplies arguments, which initialize the parameters. The function body then works with these local values.

Consider converting a small temperature from Celsius to Fahrenheit. The formula is `celsius * 9.0 / 5.0 + 32.0`. Using floating-point operands preserves the fractional part. Naming the operation lets a reader see the caller's purpose without repeating arithmetic in several places.

### C example
```c
#include <stdio.h>

double fahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0;
}

int add_one(int value) {
    value += 1;
    return value;
}

int main(void) {
    int count = 4;
    int next = add_one(count);
    printf("count=%d next=%d\n", count, next);
    printf("20 C = %.1f F\n", fahrenheit(20.0));
    return 0;
}
```

### C++ example
```cpp
#include <iostream>

double fahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0;
}

int add_one(int value) {
    value += 1;
    return value;
}

int main() {
    int count = 4;
    int next = add_one(count);
    std::cout << "count=" << count << " next=" << next << '\n';
    std::cout << "20 C = " << fahrenheit(20.0) << " F\n";
    return 0;
}
```

## Copies and scope
Both programs print count 4 and next 5. The parameter `value` is a copy of the caller's integer. Changing that parameter does not change `count`; the return value communicates a result back to the caller. Calling `add_one(count)` without storing or using its result would leave `count` unchanged.

A local variable is visible only in its enclosing scope. The parameter `celsius` is available inside `fahrenheit`, not inside `main`. The function's name is available to the caller because the function definition appears before the call. In a larger file, a declaration can introduce a function before its later definition.

## Design a small contract
The temperature function accepts a finite, reasonably sized input and returns a converted value; it does not read input or print. Keeping calculation separate from input/output makes it easier to reuse and inspect. A function should also state any domain restriction rather than silently assuming that every possible input is meaningful.

Avoid global variables as an easy way to share intermediate values. Hidden state makes the same call depend on what happened earlier. Explicit parameters and returned values give the caller a clearer contract. Mutation through pointers or C++ references is possible, but it should be an intentional part of that contract, as the memory lesson will show.

> A non-void function must return an appropriate value on every reachable path. An early return can make error paths clear, but it does not replace checking the function's contract.

## Key takeaways
- Parameters describe inputs; arguments supply them at a call.
- Ordinary value parameters are copies, so callers must use returned results.
- A small function with a clear contract is easier to reason about than duplicated arithmetic or hidden global state.

## Check your understanding
What values do `count` and `next` hold after the call? How would the calling statement change if you wanted count itself to become 5?
