## Learning objectives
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
