import { DataGrid } from "data-griddle";

import type { Column } from "data-griddle";

type Person = { id: number; name: string };

const rows: Person[] = [
  { id: 1, name: "Ada" },
  { id: 2, name: "Grace" },
  { id: 3, name: "Alan" },
];

const columns: Column<Person>[] = [
  { id: "id", name: "ID", accessor: (row) => row.id },
  { id: "name", name: "Name", accessor: (row) => row.name },
];

export default function App() {
  return (
    <DataGrid
      aria-label="People"
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
    />
  );
}
