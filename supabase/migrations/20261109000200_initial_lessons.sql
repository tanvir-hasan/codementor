-- Generated from supabase/content by scripts/generate-curriculum-seed.mjs.
-- Frozen after application: use a NEW migration for subsequent content changes.
begin;
insert into public.subjects (id, slug, title, description, position, published) values
('10000000-0000-4000-8000-000000000001', 'programming-fundamentals', 'Programming Fundamentals', 'Build a shared foundation in C and C++: program flow, functions, arrays, strings and memory.', 1, true),
('10000000-0000-4000-8000-000000000002', 'data-structures', 'Data Structures', 'Use arrays, stacks, queues and linked lists to organize data. Read after Programming Fundamentals.', 2, true);
insert into public.lessons (id, subject_id, slug, title, body_markdown, position, version, published) values
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'first-program-and-values', 'Your first program: values, types and input', $lesson$## Learning objectives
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
$lesson$, 1, 1, true),
('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'decisions-and-loops', 'Decisions, loops and tracing execution', $lesson$## Learning objectives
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
$lesson$, 2, 1, true),
('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'functions-and-scope', 'Functions, parameters and scope', $lesson$## Learning objectives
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
$lesson$, 3, 1, true),
('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'arrays-and-strings', 'Arrays, indices and strings', $lesson$## Learning objectives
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
$lesson$, 4, 1, true),
('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'pointers-and-lifetime', 'Pointers, addresses and object lifetime', $lesson$## Learning objectives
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
$lesson$, 5, 1, true),
('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', 'array-search', 'Array traversal and searching', $lesson$## Learning objectives
- State the contract of a search operation.
- Trace linear search and binary search.
- Explain why binary search requires sorted input.
- Compare linear and logarithmic growth without treating either as always better.

## Start with the contract
A search answers whether a target exists and, if appropriate, at which index. Our examples return an index when found and -1 otherwise. They assume a small array whose count fits in int. If duplicate targets exist, these implementations do not share the same promise about which matching index is returned.

Before proceeding, be comfortable with arrays, loops and functions from Programming Fundamentals. A data structure's layout and an algorithm's preconditions belong together: a faster-looking algorithm can be wrong when applied to unsuitable data.

### C: linear search
Linear search checks elements from left to right and returns at the first match. It works on unsorted arrays because it makes no assumptions about the order of unseen values.

```c
#include <stdio.h>

int find_first(const int values[], int count, int target) {
    for (int i = 0; i < count; i++) {
        if (values[i] == target) return i;
    }
    return -1;
}

int main(void) {
    int values[] = {9, 3, 7, 3};
    printf("%d\n", find_first(values, 4, 3));
    printf("%d\n", find_first(values, 4, 5));
    return 0;
}
```

The results are 1 and -1. In the worst case, linear search examines all N elements, so its running time grows as O(N). A match near the beginning can finish much sooner.

### C++: binary search
Binary search uses sorted ascending input. If the middle value is too small, the target cannot appear to its left. This permits discarding roughly half the remaining candidates at each step.

```cpp
#include <iostream>

int find_sorted(const int values[], int count, int target) {
    int low = 0, high = count - 1;
    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (values[mid] == target) return mid;
        if (values[mid] < target) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}

int main() {
    int values[] = {3, 5, 7, 9, 11};
    std::cout << find_sorted(values, 5, 9) << '\n';
    std::cout << find_sorted(values, 5, 8) << '\n';
    return 0;
}
```

For target 9, the first middle value is 7. The search moves low to 3 and then finds index 3. For target 8, the candidate interval eventually becomes empty. Moving past mid with `mid + 1` or `mid - 1` ensures progress; retaining mid can cause an infinite loop.

## Choose with the whole task in mind
Binary search takes O(log N) comparisons on this random-access sorted array. Sorting an unsorted array first has its own cost, so one search on a small unsorted input may not justify it. Repeated searches on stable sorted data are a different situation. The midpoint formula avoids adding two potentially large indices, though all index arithmetic still needs to respect the stated count contract.

> Sorted input is a precondition, not a result of calling binary search. Reusing the linear-search example's unsorted values in the binary-search function is incorrect.

## Key takeaways
- Define not-found behavior and duplicate behavior explicitly.
- Linear search works without ordering; binary search exploits ordering.
- Each iteration must shrink the candidate range while preserving possible matches.

## Check your understanding
Trace the candidate interval for target 8. Explain why a smaller comparison count does not automatically justify sorting data before a single search.
$lesson$, 1, 1, true),
('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000002', 'stacks-and-queues', 'Stacks and queues: choosing an access rule', $lesson$## Learning objectives
- Distinguish last-in-first-out from first-in-first-out access.
- Represent a stack using a fixed array and a count.
- Explain the head and size of a circular queue.
- Detect full and empty states before accessing storage.

## Choose an access rule
A stack removes the most recently added item first: last in, first out (LIFO). Undo history is a useful mental example. A queue removes the oldest waiting item first: first in, first out (FIFO). Tasks waiting for a printer behave more like a queue. These are abstract access rules; arrays and links are possible implementations.

### C: a bounded stack
The variable `used` is both the number of stored elements and the next free index. Pushing writes at that index and increments used. Popping decrements first, then reads the last occupied index.

```c
#include <stdio.h>

enum { CAPACITY = 3 };
int push(int values[], int *used, int value) {
    if (*used == CAPACITY) return 0;
    values[(*used)++] = value;
    return 1;
}
int pop(int values[], int *used, int *result) {
    if (*used == 0) return 0;
    *result = values[--(*used)];
    return 1;
}
int main(void) {
    int values[CAPACITY] = {0}, used = 0, value = 0;
    push(values, &used, 10);
    push(values, &used, 20);
    while (pop(values, &used, &value)) printf("%d\n", value);
    return 0;
}
```

The output is 20 then 10. The functions assume non-null pointers, an array of CAPACITY elements, and a valid used count between zero and capacity. Returning a success flag distinguishes an empty stack from a legitimate stored value of zero.

### C++: a circular queue
This example exposes its state directly for learning. Head identifies the oldest item; size counts the current items. A new value goes to `(head + size) % capacity`. Removing advances head modulo capacity, reusing storage instead of shifting every item.

```cpp
#include <iostream>
#include <initializer_list>

int main() {
    constexpr int capacity = 3;
    int values[capacity] = {0};
    int head = 0, size = 0;
    for (int value : {10, 20, 30}) {
        if (size < capacity) {
            values[(head + size) % capacity] = value;
            size++;
        }
    }
    while (size > 0) {
        int value = values[head];
        head = (head + 1) % capacity;
        size--;
        std::cout << value << '\n';
    }
    return 0;
}
```

The queue prints 10, 20 and 30. A later insertion can wrap around to index zero. Tracking size avoids confusing an empty queue with a full queue when head and an insertion index coincide.

## Boundaries are part of the operation
For these bounded-array representations, each push/pop or enqueue/dequeue takes O(1) time and storage capacity is fixed. A full structure must reject an insertion or follow an explicitly chosen alternative policy. An empty removal must not return uninitialized storage. These examples reject unavailable operations rather than silently overwriting data.

> Do not use a special data value such as -1 to mean empty if -1 might be valid data. Separate operation status from the returned value.

## Key takeaways
- A stack reverses removal order; a queue preserves arrival order.
- Store enough state to distinguish empty, full and valid positions.
- Check boundaries before accessing the backing array.

## Check your understanding
After pushing A then B, which item does a stack remove first? After enqueuing A then B, which does a queue remove first? Trace where the next insertion goes after one circular-queue removal.
$lesson$, 2, 1, true),
('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000002', 'linked-lists', 'Singly linked lists and safe traversal', $lesson$## Learning objectives
- Describe a node's data and next link.
- Trace a singly linked list from head to the null link.
- Distinguish changing a link from copying a node's value.
- Explain why node lifetime must outlast traversal.

## Follow links instead of indices
An array places elements contiguously and supports direct indexed access. A singly linked list stores a next link in each node. Head identifies the first node, and a null head represents an empty list. A null next link marks the end. Nodes do not need to occupy adjacent storage.

Before reading this lesson, review pointers and object lifetime. A link describes where to go next, but it does not prove that the destination is still alive. List operations therefore need both structural reasoning and an ownership policy.

### C: allocate, traverse and release
The self-referential struct contains a pointer to another Node. Allocation is checked before any dereference. To release the list, save the next link before freeing the current node: reading a link after free would access an object whose lifetime has ended.

```c
#include <stdio.h>
#include <stdlib.h>

struct Node { int value; struct Node *next; };

int main(void) {
    struct Node *head = malloc(sizeof *head);
    if (head == NULL) return 1;
    struct Node *tail = malloc(sizeof *tail);
    if (tail == NULL) { free(head); return 1; }
    *head = (struct Node){10, tail};
    *tail = (struct Node){20, NULL};

    for (struct Node *node = head; node != NULL; node = node->next) {
        printf("%d\n", node->value);
    }
    while (head != NULL) {
        struct Node *next = head->next;
        free(head);
        head = next;
    }
    return 0;
}
```

### C++: make lifetime explicit
For two known nodes, dynamic allocation is unnecessary. These local nodes remain alive throughout traversal. Head and next are non-owning pointers; they must not escape the nodes' scope. This demonstrates linkage without teaching manual new/delete as a default ownership model.

```cpp
#include <iostream>

struct Node { int value; Node* next; };

int main() {
    Node second{20, nullptr};
    Node first{10, &second};
    Node* head = &first;
    for (Node* node = head; node != nullptr; node = node->next) {
        std::cout << node->value << '\n';
    }
    return 0;
}
```

Both examples print 10 then 20. The expression `node->value` accesses a member of the pointed-to node. Moving the traversal pointer does not delete or rearrange nodes; it changes which node the local variable refers to.

## Understand costs and failure modes
Finding the kth node requires following links from head, so indexed lookup takes O(N) time. Inserting after an already-known node can change a fixed number of links in O(1), but locating that node may first cost O(N). Allocation costs and memory overhead also matter when comparing a list with an array.

An accidental cycle makes a traversal that waits for null run forever. Losing the last owning reference to an allocated node leaks memory. Freeing a node while another link still points to it creates a dangling link. None of these errors is prevented merely by choosing a linked representation.

> Never free the C++ example's local nodes: they were not allocated with malloc. Match a lifetime-management operation to the way an object was created.

## Key takeaways
- Head and next links define list structure; null terminates this representation.
- Traversal needs live nodes and a progress rule that reaches the end.
- Account for lookup, ownership and memory overhead, not only link-update cost.

## Check your understanding
Why is next saved before free in C? What would happen if the second node's next pointer were changed to head before traversal?
$lesson$, 3, 1, true);
commit;
