import { useState } from "react";
import * as XLSX from "xlsx";

export type Testcase = {
  id: string;
  title: string;
  description?: string;
  steps?: string[] | string;
  expected?: string;
  tags?: string[];
  testData?: string;
  expectedResult?: string;
};

const SAMPLE_TESTCASES: Testcase[] = [
  {
    id: "TC-001",
    title: "User login with valid credentials",
    description: "Verify user can log in successfully",
    steps: ["Navigate to login page", "Enter email", "Enter password", "Click Sign In"],
    expected: "User is redirected to dashboard",
    tags: ["auth", "critical"],
  },
  {
    id: "TC-002",
    title: "Login with invalid password",
    description: "Verify error message on wrong password",
    steps: ["Navigate to login page", "Enter valid email", "Enter wrong password", "Click Sign In"],
    expected: "Error message displayed",
    tags: ["auth", "negative"],
  },
  {
    id: "TC-003",
    title: "Logout functionality",
    description: "Verify user can logout successfully",
    steps: ["Login to dashboard", "Click user menu", "Click Logout"],
    expected: "User is logged out and redirected to login page",
    tags: ["auth"],
  },
];

type Props = {
  testcases?: Testcase[];
};

export default function TestcaseDownloader({ testcases }: Props): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<"excel" | "csv" | "json">("excel");
  const rowsData: Testcase[] = testcases && testcases.length ? testcases : SAMPLE_TESTCASES;

  const convertToXLSX = (format: "excel" | "csv" | "json"): XLSX.WorkBook => {
    const wb = XLSX.utils.book_new();

    if (format === "excel") {
      const data = rowsData.map((tc) => ({
        "Test ID": tc.id,
        "Test Title": tc.title,
        Description: tc.description || tc.title || "",
        "Expected Result": tc.expected || tc.expectedResult || "",
        Tags: (tc.tags || []).join(", "),
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = [{ wch: 12 }, { wch: 40 }, { wch: 50 }, { wch: 40 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, ws, "Testcases");
    } else if (format === "csv") {
      const headers = ["Test ID", "Test Title", "Description", "Steps", "Expected Result", "Tags"];
      const rows = [headers, ...rowsData.map((tc) => [
        tc.id,
        tc.title,
        tc.description || "",
        Array.isArray(tc.steps) ? tc.steps.join(" → ") : (tc.steps || ""),
        tc.expected || tc.expectedResult || "",
        (tc.tags || []).join(", "),
      ])];
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws["!cols"] = [{ wch: 12 }, { wch: 40 }, { wch: 50 }, { wch: 40 }, { wch: 20 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, ws, "CSV_Data");
    } else {
      // JSON format embedded in Excel
      const jsonStr = JSON.stringify(rowsData, null, 2);
      const wsJson = XLSX.utils.aoa_to_sheet([["Raw JSON"], [jsonStr]]);
      XLSX.utils.book_append_sheet(wb, wsJson, "Raw_JSON");

      // Steps sheet: one row per step
      const stepsAoA: any[][] = [["Test ID", "Step #", "Step Description", "Test Data", "Expected Result"]];
      for (const tc of rowsData) {
        const stepsArr = Array.isArray(tc.steps) ? tc.steps : (tc.steps ? String(tc.steps).split(/\r?\n/) : []);
        if (stepsArr.length === 0) {
          stepsAoA.push([tc.id, 1, "(no steps)", tc.testData || "", tc.expected || tc.expectedResult || ""]);
        } else {
          for (let i = 0; i < stepsArr.length; i++) {
            stepsAoA.push([tc.id, i + 1, stepsArr[i], tc.testData || "", i === stepsArr.length - 1 ? (tc.expected || tc.expectedResult || "") : "Step completed"]);
          }
        }
      }
      const wsSteps = XLSX.utils.aoa_to_sheet(stepsAoA);
      wsSteps["!cols"] = [{ wch: 12 }, { wch: 8 }, { wch: 60 }, { wch: 30 }, { wch: 40 }];
      XLSX.utils.book_append_sheet(wb, wsSteps, "Steps");
    }

    return wb;
  };

  const handleDownload = () => {
    const wb = convertToXLSX(selectedFormat);
    XLSX.writeFile(wb, `testcases_${selectedFormat}.xlsx`);
    setIsOpen(false);
  };

  return (
    <>
      {/* Fixed Bottom Button */}
      <div
        style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          zIndex: 9998,
        }}
      >
        <button
          onClick={() => setIsOpen(!isOpen)}
          style={{
            padding: "12px 16px",
            backgroundColor: "#0b5fff",
            color: "white",
            border: "none",
            borderRadius: 8,
            fontSize: 14,
            fontWeight: 600,
            cursor: "pointer",
            boxShadow: "0 4px 12px rgba(11, 95, 255, 0.3)",
            transition: "all 0.2s ease",
          }}
          onMouseOver={(e) => {
            (e.target as HTMLButtonElement).style.boxShadow =
              "0 6px 16px rgba(11, 95, 255, 0.4)";
          }}
          onMouseOut={(e) => {
            (e.target as HTMLButtonElement).style.boxShadow =
              "0 4px 12px rgba(11, 95, 255, 0.3)";
          }}
        >
          📥 Download Testcases
        </button>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          style={{
            position: "fixed",
            bottom: 90,
            right: 24,
            backgroundColor: "white",
            border: "1px solid #e0e0e0",
            borderRadius: 8,
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.12)",
            padding: 16,
            width: 280,
            zIndex: 9999,
          }}
        >
          <h3 style={{ margin: "0 0 12px 0", fontSize: 14, fontWeight: 700 }}>
            Select Export Format
          </h3>
          <p style={{ margin: "0 0 12px 0", fontSize: 12, color: "#666" }}>
            ⚠️ All formats download as .xlsx
          </p>

          <div style={{ marginBottom: 12 }}>
            <label style={{ display: "block", marginBottom: 8, cursor: "pointer" }}>
              <input
                type="radio"
                name="format"
                value="excel"
                checked={selectedFormat === "excel"}
                onChange={() => setSelectedFormat("excel")}
                style={{ marginRight: 8 }}
              />
              <span style={{ fontSize: 13 }}>📊 Excel (Native Table)</span>
            </label>

            <label style={{ display: "block", marginBottom: 8, cursor: "pointer" }}>
              <input
                type="radio"
                name="format"
                value="csv"
                checked={selectedFormat === "csv"}
                onChange={() => setSelectedFormat("csv")}
                style={{ marginRight: 8 }}
              />
              <span style={{ fontSize: 13 }}>📋 CSV (CSV in .xlsx)</span>
            </label>

            <label style={{ display: "block", marginBottom: 12, cursor: "pointer" }}>
              <input
                type="radio"
                name="format"
                value="json"
                checked={selectedFormat === "json"}
                onChange={() => setSelectedFormat("json")}
                style={{ marginRight: 8 }}
              />
              <span style={{ fontSize: 13 }}>{ } JSON (JSON in .xlsx)</span>
            </label>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => setIsOpen(false)}
              style={{
                flex: 1,
                padding: "8px 12px",
                backgroundColor: "#f5f5f5",
                border: "1px solid #d0d0d0",
                borderRadius: 6,
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleDownload}
              style={{
                flex: 1,
                padding: "8px 12px",
                backgroundColor: "#0b5fff",
                color: "white",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Download .xlsx
            </button>
          </div>
        </div>
      )}
    </>
  );
}
