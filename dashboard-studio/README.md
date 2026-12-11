# Prompt Dashboard Studio

## Run locally (Windows PowerShell)

1. Extract the ZIP file.
2. Open PowerShell in the `prompt-dashboard-studio` folder (the folder containing `package.json`).
3. Run:

```powershell
npm.cmd install
npm.cmd run dev
```

4. Open the localhost URL printed in the terminal (usually http://localhost:5173).

If PowerShell is currently in the folder above `prompt-dashboard-studio`, first run:

```powershell
cd .\prompt-dashboard-studio
```

## Production build

```powershell
npm.cmd run build
```


## Dashboard export updates

- Each chart has its own editable title.
- Chart-specific X-axis, Y-axis, and optional legend selections are included in the downloaded HTML.
- Exported charts show axis labels and values, and the full dataset preview includes every uploaded column.
- Export pagination is shown only when more than four charts create multiple pages.
- Charts can be moved and resized independently using their header and resize handles.
