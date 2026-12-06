## Learning objectives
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
