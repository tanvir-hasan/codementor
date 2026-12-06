## Learning objectives
- Distinguish an object's value from its address.
- Read address-of and dereference expressions.
- Explain mutation through a C pointer and a C++ reference.
- Recognize null, dangling and out-of-bounds pointer use.

## A pointer refers to an object
A variable occupies storage during its lifetime. The expression `&score` obtains its address. An `int *` can hold the address of an int, and `*pointer` accesses the int it points to. The asterisk in a declaration describes a type; in an expression it performs dereferencing.

Copying a pointer copies an address, not the pointed-to object. A function that receives a copied pointer can still change the original object through that address. This differs from changing an ordinary value parameter.

### C example
```c
#include <stdio.h>

void add_bonus(int *score, int bonus) {
    if (score != NULL) {
        *score += bonus;
    }
}

int main(void) {
    int mark = 60;
    int *location = &mark;
    add_bonus(location, 5);
    printf("mark=%d pointed value=%d\n", mark, *location);
    return 0;
}
```

Both printed values are 65. The function's pointer parameter is a copy, but it points at the caller's `mark`. The contract permits a null pointer and simply does nothing for that case. For this bounded example the addition fits in int; arbitrary bonuses need range validation.

### C++ example
A reference is an alias for an existing object. This function takes an `int&`, so its parameter refers to the caller's int rather than a separate copied integer.

```cpp
#include <iostream>

void add_bonus(int& score, int bonus) {
    score += bonus;
}

int main() {
    int mark = 60;
    add_bonus(mark, 5);
    int* location = &mark;
    if (location != nullptr) {
        std::cout << "mark=" << mark
                  << " pointed value=" << *location << '\n';
    }
    return 0;
}
```

The reference parameter must be bound to a valid object. It is useful when mutation is intended and absence is not a valid input. C++ pointers can represent absence with `nullptr`. Using a reference does not extend an arbitrary object's lifetime.

## Lifetime is a separate question
The local `mark` exists until `main` leaves its scope. Returning a pointer to a function's local int would leave a pointer to storage whose object no longer exists. That pointer is dangling even if its address is nonzero. A null check cannot detect this mistake.

Dynamic allocation creates objects whose lifetime must be managed separately. C allocation pairs `malloc` with `free`; a successful allocation still has to be initialized. In C++, ownership-aware containers and smart pointers are preferred for ordinary application code. The linked-list lesson uses a small lifetime-controlled example to make links visible, rather than introducing a general allocator.

> Dereference only when you can explain what object is being referenced, that it is still alive, and that the access stays within its bounds. A non-null address alone is insufficient evidence.

## Key takeaways
- An address identifies storage; dereferencing accesses a live object at that address.
- Pointer copies can mutate shared objects; value copies cannot do so by themselves.
- References and null checks do not solve lifetime or ownership problems.

## Check your understanding
Why does add_bonus change mark while the earlier add_one function did not? Would checking a pointer for null make returning the address of a local variable safe?
