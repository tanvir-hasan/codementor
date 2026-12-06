export const examples = [
  { name: 'Hello C', language: 'c', source: '#include <stdio.h>\nint main(void) { puts("Hello C"); return 0; }', stdin: '', expected: 'Hello C\n' },
  { name: 'Hello C++17', language: 'cpp', source: '#include <iostream>\nint main() { if constexpr (true) std::cout << "Hello C++17\\n"; }', stdin: '', expected: 'Hello C++17\n' },
  { name: 'Read stdin until EOF', language: 'c', source: '#include <stdio.h>\nint main(void) { int n, sum = 0; while (scanf("%d", &n) == 1) sum += n; printf("%d\\n", sum); return 0; }', stdin: '2 3\n', expected: '5\n' },
  { name: 'Compilation error', language: 'c', source: 'int main(void) { this is not valid C; }', stdin: '', expected: '' },
  { name: 'Infinite loop', language: 'c', source: 'int main(void) { for (;;) {} }', stdin: '', expected: '' },
  { name: 'Excessive output', language: 'c', source: '#include <stdio.h>\nint main(void) { for (;;) puts("public output"); }', stdin: '', expected: '' },
  { name: 'Runtime trap', language: 'c', source: 'int main(void) { __builtin_trap(); }', stdin: '', expected: '' },
];
