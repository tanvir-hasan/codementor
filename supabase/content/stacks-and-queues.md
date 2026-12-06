## Learning objectives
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
