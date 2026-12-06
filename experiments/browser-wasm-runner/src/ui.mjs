import { examples } from './examples.mjs';
const select = document.querySelector('#example');
examples.forEach((example, index) => {
  const option = document.createElement('option'); option.value = index; option.textContent = example.name; select.append(option);
});
function load() {
  const example = examples[Number(select.value)];
  for (const field of ['source', 'language', 'stdin', 'expected']) document.querySelector(`#${field}`).value = example[field];
}
select.addEventListener('change', load); load();
// Intentionally no C/C++ Run handler until assets and lower-level controls qualify.
