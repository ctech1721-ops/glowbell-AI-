
import { useCallback, useEffect, useMemo, useState } from "react";

const formatDate = (value) => {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

const formatDuration = (seconds) => {
  const total = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = Math.floor(total % 60);

  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
};

function DailyUsageLineChart({ dailyUsage = [] }) {
  const rows = [...dailyUsage]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(-14);

  if (!rows.length) {
    return (
      <div className="gx-owner-chart-empty">
        No daily usage data available.
      </div>
    );
  }

  const width = 760;
  const height = 300;
  const left = 55;
  const right = 55;
  const top = 30;
  const bottom = 55;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;

  const messages = rows.map((day) =>
    Math.max(0, Number(day.messageCount || 0))
  );

  const minutes = rows.map((day) =>
    Math.max(0, Number(day.activeSeconds || 0) / 60)
  );

  const maxMessages = Math.max(1, ...messages);
  const maxMinutes = Math.max(1, ...minutes);

  const getX = (index) =>
    left +
    (rows.length === 1
      ? chartWidth / 2
      : (index / (rows.length - 1)) * chartWidth);

  const getY = (value, max) =>
    top + chartHeight - (value / max) * chartHeight;

  const messagePoints = messages
    .map(
      (value, index) =>
        `${getX(index)},${getY(value, maxMessages)}`
    )
    .join(" ");

  const timePoints = minutes
    .map(
      (value, index) =>
        `${getX(index)},${getY(value, maxMinutes)}`
    )
    .join(" ");

  return (
    <section className="gx-owner-chart">
      <div className="gx-owner-chart-legend">
        <span className="gx-owner-legend-message">
          ● Daily messages
        </span>
        <span className="gx-owner-legend-time">
          ● Active time (minutes)
        </span>
      </div>

      <div className="gx-owner-chart-scroll">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Daily messages and active time line chart"
          className="gx-owner-line-chart"
        >
          {[0, 1, 2, 3, 4].map((step) => {
            const y = top + (chartHeight / 4) * step;

            return (
              <line
                key={step}
                x1={left}
                y1={y}
                x2={width - right}
                y2={y}
                stroke="currentColor"
                opacity="0.16"
                strokeDasharray="4 5"
              />
            );
          })}

          <polyline
            points={messagePoints}
            fill="none"
            stroke="#4285f4"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <polyline
            points={timePoints}
            fill="none"
            stroke="#16a36a"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {rows.map((day, index) => (
            <g key={day.date}>
              <circle
                cx={getX(index)}
                cy={getY(messages[index], maxMessages)}
                r="5"
                fill="#4285f4"
              >
                <title>
                  {messages[index]} messages
                </title>
              </circle>

              <circle
                cx={getX(index)}
                cy={getY(minutes[index], maxMinutes)}
                r="5"
                fill="#16a36a"
              >
                <title>
                  {minutes[index].toFixed(1)} active minutes
                </title>
              </circle>

              <text
                x={getX(index)}
                y={height - 20}
                textAnchor="middle"
                fontSize="11"
                fill="currentColor"
              >
                {new Date(`${day.date}T00:00:00`).toLocaleDateString(
                  undefined,
                  { day: "numeric", month: "short" }
                )}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="gx-owner-chart-summary">
        <span>
          Total messages: {messages.reduce((a, b) => a + b, 0)}
        </span>
        <span>
          Total active time:{" "}
          {formatDuration(
            minutes.reduce((a, b) => a + b, 0) * 60
          )}
        </span>
      </div>
    </section>
  );
}

export default function OwnerDashboard({ token, onLogout }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [query, setQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/owner/usage", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load users.");
      }

      setData(result);
      setError("");
      setUpdatedAt(new Date());
    } catch (err) {
      setError(err.message || "Could not load users.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setError(
        "Owner session missing. Log in with the owner email from the main login page."
      );
      return undefined;
    }

    load();

    const id = window.setInterval(load, 60000);

    return () => window.clearInterval(id);
  }, [token, load]);

  const allUsers = data?.users || [];

  const users = useMemo(() => {
    const q = query.trim().toLowerCase();

    return allUsers
      .filter(
        (user) =>
          !q ||
          `${user.email} ${user.name || ""}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) =>
        (b.lastSeenAt || b.lastSignInAt || "").localeCompare(
          a.lastSeenAt || a.lastSignInAt || ""
        )
      );
  }, [allUsers, query]);

  const selectedUser = useMemo(
    () =>
      allUsers.find((user) => user.id === selectedUserId) || null,
    [allUsers, selectedUserId]
  );

  const loggedInUsers = allUsers.filter(
    (user) => user.lastSignInAt
  ).length;

  const totals = data?.totals || {};

  return (
    <main className="gx-owner">
      <header className="gx-owner-head">
        <div>
          <h1>Global Owner Dashboard</h1>
          <p>
            User details and usage analytics
            {updatedAt && (
              <> · Updated {updatedAt.toLocaleTimeString()}</>
            )}
          </p>
        </div>

        <div className="gx-owner-head-actions">
          <button type="button" onClick={load}>
            Refresh
          </button>
          <button type="button" onClick={onLogout}>
            Logout
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="gx-owner-alert">
          {error}
        </p>
      )}

      {loading && (
        <p className="gx-owner-muted">
          Loading usage details…
        </p>
      )}

      {!loading && !error && (
        <>
          {selectedUser ? (
            <section className="gx-owner-detail">
              <button
                type="button"
                className="gx-owner-back"
                onClick={() => setSelectedUserId(null)}
              >
                ← Back to all users
              </button>

              <h2 className="gx-owner-sub">
                Individual user details
              </h2>

              <div className="gx-owner-user-heading">
                <strong>
                  {selectedUser.name ||
                    selectedUser.email.split("@")[0] ||
                    "User"}
                </strong>
                <span>{selectedUser.email}</span>
              </div>

              <section className="gx-owner-cards">
                <div>
                  <small>Total messages</small>
                  <strong>
                    {selectedUser.totalMessages ?? 0}
                  </strong>
                </div>

                <div>
                  <small>Total active time</small>
                  <strong>
                    {formatDuration(
                      selectedUser.totalActiveSeconds
                    )}
                  </strong>
                </div>

                <div>
                  <small>Total chats</small>
                  <strong>
                    {selectedUser.totalChats ?? 0}
                  </strong>
                </div>
              </section>

              <h2 className="gx-owner-sub">
                Daily usage line chart
              </h2>

              <DailyUsageLineChart
                dailyUsage={selectedUser.dailyUsage || []}
              />

              <h2 className="gx-owner-sub">
                Login and activity details
              </h2>

              <div className="gx-owner-table-wrap">
                <table className="gx-owner-table">
                  <tbody>
                    <tr>
                      <th>Last login</th>
                      <td>
                        {formatDateTime(selectedUser.lastSignInAt)}
                      </td>
                    </tr>
                    <tr>
                      <th>Last used</th>
                      <td>
                        {formatDateTime(selectedUser.lastSeenAt)}
                      </td>
                    </tr>
                    <tr>
                      <th>Registered</th>
                      <td>
                        {formatDateTime(selectedUser.createdAt)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h2 className="gx-owner-sub">
                Chat-wise message usage
              </h2>

              <div className="gx-owner-table-wrap">
                <table className="gx-owner-table">
                  <thead>
                    <tr>
                      <th>Chat</th>
                      <th>User messages</th>
                      <th>AI replies</th>
                      <th>Total messages</th>
                      <th>Last updated</th>
                    </tr>
                  </thead>

                  <tbody>
                    {(selectedUser.chats || []).map((chat) => (
                      <tr key={chat.id}>
                        <td>
                          <strong>{chat.title}</strong>
                        </td>
                        <td>{chat.userMessages}</td>
                        <td>{chat.assistantMessages}</td>
                        <td>{chat.totalMessages}</td>
                        <td>{formatDateTime(chat.updatedAt)}</td>
                      </tr>
                    ))}

                    {(!selectedUser.chats ||
                      selectedUser.chats.length === 0) && (
                      <tr>
                        <td
                          colSpan={5}
                          className="gx-owner-muted"
                        >
                          No saved chats found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <>
              <section className="gx-owner-cards">
                <div>
                  <small>Total registered users</small>
                  <strong>
                    {data?.totalUsers ?? allUsers.length}
                  </strong>
                </div>

                <div>
                  <small>Users who have logged in</small>
                  <strong>{loggedInUsers}</strong>
                </div>

                <div>
                  <small>Users never logged in</small>
                  <strong>
                    {allUsers.length - loggedInUsers}
                  </strong>
                </div>
              </section>

              <h2 className="gx-owner-sub">
                Overall usage
              </h2>

              <section className="gx-owner-cards">
                <div>
                  <small>Total messages</small>
                  <strong>{totals.totalMessages ?? 0}</strong>
                </div>

                <div>
                  <small>Total active time</small>
                  <strong>
                    {formatDuration(totals.totalActiveSeconds)}
                  </strong>
                </div>

                <div>
                  <small>Total chats</small>
                  <strong>{totals.totalChats ?? 0}</strong>
                </div>
              </section>

              <h2 className="gx-owner-sub">
                All users — daily usage line chart
              </h2>

              <DailyUsageLineChart
                dailyUsage={data?.dailyUsage || []}
              />

              <section className="gx-owner-toolbar">
                <input
                  className="gx-owner-search"
                  type="search"
                  placeholder="Search user by name or email"
                  value={query}
                  onChange={(event) =>
                    setQuery(event.target.value)
                  }
                />
              </section>

              <h2 className="gx-owner-sub">
                Registered users
              </h2>

              <p className="gx-owner-muted">
                Click a user's email to view their individual analytics.
              </p>

              <div className="gx-owner-table-wrap">
                <table className="gx-owner-table">
                  <thead>
                    <tr>
                      <th>User name</th>
                      <th>Email</th>
                      <th>Last login date</th>
                      <th>Last date used</th>
                    </tr>
                  </thead>

                  <tbody>
                    {users.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="gx-owner-muted"
                        >
                          No users found.
                        </td>
                      </tr>
                    )}

                    {users.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <strong>
                            {user.name ||
                              user.email.split("@")[0] ||
                              "User"}
                          </strong>
                        </td>

                        <td>
                          <button
                            type="button"
                            className="gx-owner-email-link"
                            onClick={() =>
                              setSelectedUserId(user.id)
                            }
                          >
                            {user.email}
                          </button>
                        </td>

                        <td>
                          {formatDateTime(user.lastSignInAt)}
                        </td>

                        <td>
                          {formatDate(
                            user.lastSeenAt || user.lastSignInAt
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}
