package main

import (
	"database/sql"
	"embed"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"mime"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed all:web/dist
var webDist embed.FS

type Place struct {
	ID      int64   `json:"id"`
	Name    string  `json:"name"`
	URL     string  `json:"url"`
	Lat     float64 `json:"lat"`
	Lng     float64 `json:"lng"`
	Visited bool    `json:"visited"`
}

var (
	reExact    = regexp.MustCompile(`!3d(-?[0-9.]+)!4d(-?[0-9.]+)`)
	reView     = regexp.MustCompile(`@(-?[0-9.]+),(-?[0-9.]+)`)
	noRedirect = &http.Client{
		Timeout:       10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
)

// resolve turns a maps.app.goo.gl short link (or a full google.com/maps/place URL) into a Place.
func resolve(raw string) (Place, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" {
		return Place{}, errors.New("not an https link")
	}
	full := u.String()
	switch {
	case u.Host == "maps.app.goo.gl":
		resp, err := noRedirect.Get(full)
		if err != nil {
			return Place{}, err
		}
		resp.Body.Close()
		full = resp.Header.Get("Location")
		if u, err = url.Parse(full); err != nil {
			return Place{}, err
		}
		if !isGoogleMaps(u) {
			return Place{}, errors.New("short link did not resolve to a Google Maps place")
		}
	case isGoogleMaps(u):
	default:
		return Place{}, errors.New("only Google Maps links are supported")
	}
	return parsePlace(raw, u)
}

func isGoogleMaps(u *url.URL) bool {
	return (u.Host == "www.google.com" || u.Host == "google.com") && strings.HasPrefix(u.Path, "/maps/place/")
}

func parsePlace(original string, u *url.URL) (Place, error) {
	seg := strings.SplitN(strings.TrimPrefix(u.EscapedPath(), "/maps/place/"), "/", 2)[0]
	name, err := url.QueryUnescape(seg)
	if err != nil || name == "" {
		return Place{}, errors.New("could not read place name")
	}
	m := reExact.FindStringSubmatch(u.String())
	if m == nil {
		m = reView.FindStringSubmatch(u.String())
	}
	if m == nil {
		return Place{}, errors.New("could not read coordinates")
	}
	lat, _ := strconv.ParseFloat(m[1], 64)
	lng, _ := strconv.ParseFloat(m[2], 64)
	return Place{Name: name, URL: strings.TrimSpace(original), Lat: lat, Lng: lng}, nil
}

func main() {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "places.db"
	}
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		log.Fatal(err)
	}
	db.SetMaxOpenConns(1) // ponytail: single writer, fine for one user
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS places (
		id INTEGER PRIMARY KEY,
		name TEXT NOT NULL,
		url TEXT NOT NULL UNIQUE,
		lat REAL NOT NULL,
		lng REAL NOT NULL,
		visited INTEGER NOT NULL DEFAULT 0
	);
	CREATE TABLE IF NOT EXISTS items (
		id INTEGER PRIMARY KEY,
		kind TEXT NOT NULL CHECK (kind IN ('todo', 'note', 'memory')),
		title TEXT NOT NULL DEFAULT '',
		body TEXT NOT NULL DEFAULT '',
		date TEXT NOT NULL DEFAULT '',
		done INTEGER NOT NULL DEFAULT 0
	);
	CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`); err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/items", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`SELECT id, kind, title, body, date, done FROM items WHERE kind = ? ORDER BY date DESC, id DESC`, r.URL.Query().Get("kind"))
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		defer rows.Close()
		items := []Item{}
		for rows.Next() {
			var it Item
			if err := rows.Scan(&it.ID, &it.Kind, &it.Title, &it.Body, &it.Date, &it.Done); err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			items = append(items, it)
		}
		writeJSON(w, items)
	})

	mux.HandleFunc("POST /api/items", func(w http.ResponseWriter, r *http.Request) {
		var it Item
		if !readJSON(w, r, &it) {
			return
		}
		err := db.QueryRow(`INSERT INTO items (kind, title, body, date, done) VALUES (?, ?, ?, ?, ?) RETURNING id`,
			it.Kind, it.Title, it.Body, it.Date, it.Done).Scan(&it.ID)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		writeJSON(w, it)
	})

	mux.HandleFunc("PUT /api/items/{id}", func(w http.ResponseWriter, r *http.Request) {
		var it Item
		if !readJSON(w, r, &it) {
			return
		}
		if _, err := db.Exec(`UPDATE items SET title = ?, body = ?, date = ?, done = ? WHERE id = ?`,
			it.Title, it.Body, it.Date, it.Done, r.PathValue("id")); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.WriteHeader(204)
	})

	mux.HandleFunc("DELETE /api/items/{id}", func(w http.ResponseWriter, r *http.Request) {
		if _, err := db.Exec(`DELETE FROM items WHERE id = ?`, r.PathValue("id")); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.WriteHeader(204)
	})

	mux.HandleFunc("GET /api/settings", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`SELECT key, value FROM settings`)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		defer rows.Close()
		out := map[string]string{}
		for rows.Next() {
			var k, v string
			rows.Scan(&k, &v)
			out[k] = v
		}
		writeJSON(w, out)
	})

	mux.HandleFunc("PUT /api/settings", func(w http.ResponseWriter, r *http.Request) {
		var in map[string]string
		if !readJSON(w, r, &in) {
			return
		}
		for k, v := range in {
			if _, err := db.Exec(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, k, v); err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
		}
		w.WriteHeader(204)
	})

	mapDir := os.Getenv("MAP_DIR")
	if mapDir == "" {
		mapDir = "map"
	}
	mux.Handle("/map/", http.StripPrefix("/map/", http.FileServerFS(os.DirFS(mapDir))))

	mux.HandleFunc("GET /api/places", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`SELECT id, name, url, lat, lng, visited FROM places ORDER BY id`)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		defer rows.Close()
		places := []Place{}
		for rows.Next() {
			var p Place
			if err := rows.Scan(&p.ID, &p.Name, &p.URL, &p.Lat, &p.Lng, &p.Visited); err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			places = append(places, p)
		}
		writeJSON(w, places)
	})

	mux.HandleFunc("POST /api/places", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ URL string }
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&in); err != nil {
			http.Error(w, "bad json", 400)
			return
		}
		p, err := resolve(in.URL)
		if err != nil {
			http.Error(w, err.Error(), 422)
			return
		}
		err = db.QueryRow(`INSERT INTO places (name, url, lat, lng) VALUES (?, ?, ?, ?)
			ON CONFLICT(url) DO UPDATE SET name = excluded.name RETURNING id, visited`,
			p.Name, p.URL, p.Lat, p.Lng).Scan(&p.ID, &p.Visited)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		writeJSON(w, p)
	})

	mux.HandleFunc("PATCH /api/places/{id}", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Visited bool }
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&in); err != nil {
			http.Error(w, "bad json", 400)
			return
		}
		if _, err := db.Exec(`UPDATE places SET visited = ? WHERE id = ?`, in.Visited, r.PathValue("id")); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.WriteHeader(204)
	})

	mux.HandleFunc("DELETE /api/places/{id}", func(w http.ResponseWriter, r *http.Request) {
		if _, err := db.Exec(`DELETE FROM places WHERE id = ?`, r.PathValue("id")); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.WriteHeader(204)
	})

	mime.AddExtensionType(".webmanifest", "application/manifest+json")
	dist, _ := fs.Sub(webDist, "web/dist")
	mux.Handle("/", http.FileServerFS(dist))

	addr := ":8740"
	log.Println("listening on", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}

type Item struct {
	ID    int64  `json:"id"`
	Kind  string `json:"kind"`
	Title string `json:"title"`
	Body  string `json:"body"`
	Date  string `json:"date"`
	Done  bool   `json:"done"`
}

func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(v); err != nil {
		http.Error(w, "bad json", 400)
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}
