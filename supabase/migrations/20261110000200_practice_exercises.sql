-- Generated initial Practice Lab content. Freeze after application; use a new migration for revisions.
begin;
insert into public.concepts(id,subject_id,slug,title,position) values('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','arithmetic','Values and arithmetic',1);
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',1,'sum-two-integers','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Add two integers','## Instructions
Read two integers and print their sum. Use an integer calculation; do not print prompts or explanatory text.

## Input
One line containing integers a and b separated by whitespace.

## Output
One integer: a + b, followed by a newline.

## Constraints
- -1000 <= a, b <= 1000
- Both input values are valid integers.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','beginner',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000001','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000001','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000001',1,'7 8
','15
','Seven plus eight is fifteen.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000001',2,'-4 4
','0
','Opposite values cancel.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000001',1,'7 8
','15
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000001',2,'0 0
','0
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000001',3,'-1000 -1000
','-2000
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000001',4,'1000 -999
','1
');
insert into public.concepts(id,subject_id,slug,title,position) values('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','conditions','Conditions and iteration',2);
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002',1,'even-or-odd','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','Classify an integer','## Instructions
Read an integer and determine whether it is even. An integer is even when its remainder on division by two is zero. Handle zero and negative values too.

## Input
One integer n.

## Output
Print EVEN or ODD using uppercase letters, followed by a newline.

## Constraints
- -10000 <= n <= 10000
- The input contains exactly one integer.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','beginner',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000002','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000002','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000002',1,'4
','EVEN
','Four is divisible by two.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000002',2,'-3
','ODD
','Negative odd numbers are still odd.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000002',1,'0
','EVEN
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000002',2,'-3
','ODD
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000002',3,'10000
','EVEN
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000002',4,'9999
','ODD
');
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000003',1,'sum-even-range','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','Sum the even values','## Instructions
Compute the sum of even integers from 1 through n, inclusive. Your program must handle an empty range when n is zero. A loop is a useful starting point; use a type that can represent the sum.

## Input
One nonnegative integer n.

## Output
The sum of the even values in the range, followed by a newline.

## Constraints
- 0 <= n <= 1000
- Use long or another type that can represent at least 250500.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','beginner',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000003','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000003','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000003',1,'6
','12
','2 + 4 + 6 = 12.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000003',2,'1
','0
','There are no even values from one through one.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000003',1,'0
','0
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000003',2,'1
','0
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000003',3,'7
','12
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000003',4,'1000
','250500
');
insert into public.concepts(id,subject_id,slug,title,position) values('60000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','arrays','Arrays and strings',3);
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000004','70000000-0000-4000-8000-000000000004',1,'array-maximum','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','Find the largest array value','## Instructions
Read an array and print its largest element. Initialize your candidate from an actual element so an array containing only negative numbers is handled correctly.

## Input
An integer n, followed by n integer elements. Whitespace may include line breaks.

## Output
The maximum element, followed by a newline.

## Constraints
- 1 <= n <= 100
- Every element is between -1000 and 1000.
- The array is nonempty.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','beginner',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000004','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000004','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000004',1,'5
7 9 5 8 6
','9
','Nine is the largest value.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000004',2,'3
-8 -2 -9
','-2
','Zero is not an element of this array.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000004',1,'1
-9
','-9
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000004',2,'3
-8 -2 -9
','-2
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000004',3,'4
5 5 5 5
','5
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000004',4,'5
1000 -1000 0 999 3
','1000
');
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000005','70000000-0000-4000-8000-000000000005',1,'count-vowels','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','Count vowels in a word','## Instructions
Count the lowercase vowels a, e, i, o and u in a word. Read the complete word without writing past your input buffer. Uppercase handling is not required for this exercise.

## Input
A nonempty word containing only lowercase English letters.

## Output
One integer: the vowel count, followed by a newline.

## Constraints
- The word contains 1 to 100 lowercase letters.
- There are no spaces inside the word.
- In C, allow storage for the terminating null character.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','beginner',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000005','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000005','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000005',1,'mentor
','2
','The vowels are e and o.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000005',2,'rhythm
','0
','None of the five specified vowels occurs.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000005',1,'a
','1
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000005',2,'rhythm
','0
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000005',3,'aeiouaeiou
','10
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000005',4,'programming
','3
');
insert into public.concepts(id,subject_id,slug,title,position) values('60000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','search','Array searching',4);
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000006','70000000-0000-4000-8000-000000000006',1,'linear-search','10000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000004','Find the first matching index','## Instructions
Search an unsorted array from left to right. Return the zero-based index of the first occurrence of the target, or -1 when it is absent. Do not sort the array: sorting changes the index contract.

## Input
Integer n, then n array elements, then one target integer.

## Output
The first matching zero-based index, or -1, followed by a newline.

## Constraints
- 0 <= n <= 100
- Elements and target are between -1000 and 1000.
- When n is zero, there are no array elements before the target.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','beginner',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000006','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000006','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000006',1,'4
9 3 7 3
3
','1
','The first occurrence is at index one.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000006',2,'3
1 2 3
8
','-1
','Eight does not occur.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000006',1,'0
5
','-1
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000006',2,'4
9 3 7 3
3
','1
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000006',3,'3
-2 0 5
-2
','0
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000006',4,'3
1 2 3
8
','-1
');
insert into public.concepts(id,subject_id,slug,title,position) values('60000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002','stack-queue','Stacks and queues',5);
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000007','70000000-0000-4000-8000-000000000007',1,'stack-operations','10000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000005','Process stack operations','## Instructions
Process a sequence of stack operations. PUSH x adds an integer. POP removes and prints the most recently pushed value; if empty, print EMPTY. Use an array and a count to represent the stack.

## Input
Integer q, then q lines containing PUSH x or POP.

## Output
For each POP, print the removed integer or EMPTY on its own line. PUSH produces no output.

## Constraints
- 1 <= q <= 100
- -1000 <= x <= 1000
- A capacity of 100 is sufficient.
- Operation names are uppercase.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','intermediate',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000007','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000007','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000007',1,'4
PUSH 10
PUSH 20
POP
POP
','20
10
','A stack removes the most recent value first.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000007',2,'1
POP
','EMPTY
','An empty removal does not read uninitialized storage.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000007',1,'1
POP
','EMPTY
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000007',2,'4
PUSH 10
PUSH 20
POP
POP
','20
10
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000007',3,'5
PUSH -1
POP
POP
PUSH 0
POP
','-1
EMPTY
0
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000007',4,'2
PUSH 1
PUSH 2
','');
insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values('70000000-0000-4000-8000-000000000008','70000000-0000-4000-8000-000000000008',1,'queue-operations','10000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000005','Process queue operations','## Instructions
Process a sequence of queue operations. ADD x adds an integer to the back. REMOVE removes and prints the oldest waiting value, or EMPTY if the queue has no values. Keep arrival order using a head index and a count.

## Input
Integer q, then q lines containing ADD x or REMOVE.

## Output
For each REMOVE, print the removed integer or EMPTY on its own line. ADD produces no output.

## Constraints
- 1 <= q <= 100
- -1000 <= x <= 1000
- A backing array of capacity 100 is sufficient.
- Operation names are uppercase.

## Evaluation
Run samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0''s expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.','intermediate',true);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000008','c','#include <stdio.h>

int main(void) {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C11',1,65536);
insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values('70000000-0000-4000-8000-000000000008','cpp','#include <iostream>

int main() {
    // Read input, solve the task, and print the requested output.
    return 0;
}
','C++17',1,65536);
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000008',1,'4
ADD 10
ADD 20
REMOVE
REMOVE
','10
20
','A queue preserves arrival order.');
insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values('70000000-0000-4000-8000-000000000008',2,'1
REMOVE
','EMPTY
','There is no value to remove.');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000008',1,'1
REMOVE
','EMPTY
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000008',2,'4
ADD 10
ADD 20
REMOVE
REMOVE
','10
20
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000008',3,'6
ADD -1
REMOVE
REMOVE
ADD 0
ADD 7
REMOVE
','-1
EMPTY
0
');
insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values('70000000-0000-4000-8000-000000000008',4,'2
ADD 1
ADD 2
','');
commit;
