package main

import (
	"net/url"
	"testing"
)

func TestParsePlace(t *testing.T) {
	raw := "https://www.google.com/maps/place/Esplanade+-+Theatres+on+the+Bay,+Singapore/@1.28,103.85,17z/data=!4m6!3m5!1s0x0:0x0!8m2!3d1.2897934!4d103.8558166!16z?entry=tts"
	u, _ := url.Parse(raw)
	p, err := parsePlace(raw, u)
	if err != nil {
		t.Fatal(err)
	}
	if p.Name != "Esplanade - Theatres on the Bay, Singapore" || p.Lat != 1.2897934 || p.Lng != 103.8558166 {
		t.Fatalf("got %+v", p)
	}
	if _, err := resolve("https://evil.example.com/maps/place/x"); err == nil {
		t.Fatal("non-google host accepted")
	}
}
