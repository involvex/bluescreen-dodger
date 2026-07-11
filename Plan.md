# bluescreen-dodger
**Kurzfassung:** Entwicklungsplan für eine Windows-exklusive Bun-TUI. Die Anwendung kombiniert statische Systeminformationen im `winfetch`-Stil mit dynamischen, tiefgehenden Metriken (Taskmanager-Stil für detaillierte Disk I/O, Active Time) durch asynchrone PowerShell-Prozesse.

### Architektur & Tech-Stack

* **Runtime:** Bun v1.x (Windows-nativ).
* **UI-Framework:** `blessed` und `blessed-contrib` (für Grid-Layouts, Graphen und Tabellen in strikter Dark-Mode-Terminal-Ästhetik).
* **Datenbeschaffung:** Asynchrone PowerShell-Skripte (`.ps1`), aufgerufen über `Bun.spawn()`, die Daten als JSON an die Bun-Main-Loop übergeben.

---

### Implementierungsplan

**1. Projekt-Setup**

* Initialisierung mit `bun init`.
* Installation der UI-Abhängigkeiten: `bun add blessed blessed-contrib`.
* Installation der Typings: `bun add -d @types/blessed @types/node`.

**2. Daten-Schicht (PowerShell-Integration)**

* **Modul A (Statisch - Winfetch):** PowerShell-Skript zur Abfrage von WMI/CIM-Klassen (`Win32_OperatingSystem`, `Win32_Processor`, `Win32_VideoController`). Abfrage erfolgt einmalig beim Start.
* **Modul B (Dynamisch - Taskmanager/gtop):** PowerShell-Skript mit einer Endlosschleife, das `Get-Counter` nutzt, um spezifische Metriken als JSON-Stream auszugeben:
* `\Processor Information(_Total)\% Processor Time`
* `\LogicalDisk(*)\Disk Read Bytes/sec`
* `\LogicalDisk(*)\Disk Write Bytes/sec`
* `\LogicalDisk(*)\% Disk Time` (für die "Aktive Zeit")
* `\LogicalDisk(*)\Avg. Disk sec/Transfer` (für die Antwortzeit)



**3. Backend-Schicht (Bun TypeScript)**

* Verwaltung der Subprozesse über `Bun.spawn()`.
* Erstellen eines Event-Emitters, der den stdout-Stream der PowerShell-Skripte parst (`JSON.parse`) und an die UI-Komponenten weiterleitet.
* Fehlerbehandlung für Berechtigungen (Admin-Rechte für bestimmte Performance Counter prüfen).

**4. UI-Schicht (TUI-Layout)**

* **Grid-System:** Definition eines 12x12 Grids.
* **Left Panel (Winfetch):** Text-Box mit statischen Host-Infos, Kernel, Uptime, Packages.
* **Top Right Panel (Graphen):** Line-Charts für CPU- und RAM-Verlauf.
* **Bottom Panel (Disk Manager):** Table-Komponente für Laufwerke. Spalten: Laufwerk (z.B. `I:`), Name, Kapazität, Read/s, Write/s, Aktive Zeit (%), Antwortzeit (ms).

---

### References
- https://github.com/involvex/gtop
- https://github.com/involvex/bun-win32 