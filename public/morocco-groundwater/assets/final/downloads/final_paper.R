# GPEC 443 Final Paper: Pumping the Desert
# Irrigation, aridity and distance to rivers and canals in Morocco, 1 km cells
#
# Run from the Work/rebuild/ folder of the Final Paper (setwd() to it first).
# Inputs:  data/morocco_irrigation_1km_clean.csv   (see data/CODEBOOK.md)
#          ../tables/v2_*.csv                      (Python reference results)
# Outputs: output/*.html and output/*.txt          (stargazer tables)
#          output/r_*.csv                          (coefficients, fit, tests)
#          output/reference_comparison_*.csv       (R minus Python)
# Maps are made in QGIS (qgis/Final Paper Maps.qgz); the 1 km grid is built by
# qgis/build_grid.py and cleaned by qgis/build_clean.py.
# Packages: sandwich, stargazer

stopifnot(file.exists("data/morocco_irrigation_1km_clean.csv"))
source("R/model_functions.R")
library(stargazer)
dir.create("output", showWarnings = FALSE)

d <- read.csv("data/morocco_irrigation_1km_clean.csv", stringsAsFactors = FALSE,
              na.strings = "")
study <- d[!is.na(d$aridity_index), ]
cat("Cells:", nrow(d), "| with climate data:", nrow(study),
    "| provinces:", length(unique(d$province_code)), "\n")

# stargazer writes text and HTML versions of each table
both <- function(stem, ...) {
  invisible(capture.output(stargazer(..., type = "html", out = file.path("output", paste0(stem, ".html")))))
  invisible(capture.output(stargazer(..., type = "text", out = file.path("output", paste0(stem, ".txt")))))
}

# ------------------------------------------------------------------
# Table 1. Summary statistics
# ------------------------------------------------------------------
sum_vars <- c(irr_gmia_pct = "Irrigated share, GMIA-NEXT (%)",
              aridity_index = "Aridity index (P/PET)", arid = "Arid (index < 0.20)",
              dist_water_km = "Distance to river or canal (km)",
              dist_river_km = "Distance to river (km)",
              far5_water = "Beyond 5 km of water", far10_water = "Beyond 10 km of water",
              gmia_valid_pct = "Valid GMIA-NEXT pixels (% of land)",
              lc_irr_pct_2024 = "Crop + tree cover 2024, cells < 0.20 (%)")
sum_df <- study[, names(sum_vars)]
both("table1_summary", sum_df, covariate.labels = unname(sum_vars),
     title = "Table 1. Summary statistics, 1 km cells with climate data", digits = 3,
     summary.stat = c("n", "mean", "sd", "min", "median", "max"))

# ------------------------------------------------------------------
# National models (GMIA-NEXT)
# ------------------------------------------------------------------
g <- gmia_models(d)
write.csv(g$terms, "output/r_gmia_terms.csv", row.names = FALSE)
write.csv(g$fit, "output/r_gmia_fit.csv", row.names = FALSE)

star_models <- function(stem, ids, objs, title, columns, labels, depvar, note) {
  res <- objs[ids]
  models <- lapply(res, `[[`, "model")
  num <- function(f, digits) sapply(res, function(r) formatC(r$fit[[f]], format = "f", digits = digits, big.mark = ","))
  args <- list(
    title = title, column.labels = columns, model.numbers = TRUE, dep.var.labels = depvar,
    covariate.labels = labels, se = unname(lapply(res, `[[`, "se")), p = unname(lapply(res, `[[`, "p")),
    add.lines = list(c("Province clusters", unname(sapply(res, function(r) r$fit$province_clusters))),
                     c("AIC", unname(num("aic", 0))), c("BIC", unname(num("bic", 0)))),
    omit.stat = c("f", "ser"), digits = 3, notes.align = "l",
    notes = c(note, "Province-clustered standard errors in parentheses; two-tailed t tests, G-1 df."))
  # stargazer takes object names from the call, so pass each model as a short symbol
  env <- new.env()
  syms <- paste0("m", seq_along(models))
  for (i in seq_along(models)) assign(syms[i], models[[i]], envir = env)
  for (type in c(html = "html", txt = "text")) {
    out <- file.path("output", paste0(stem, if (type == "html") ".html" else ".txt"))
    call <- as.call(c(quote(stargazer::stargazer), lapply(syms, as.name), args, list(type = type, out = out)))
    invisible(capture.output(eval(call, env)))
  }
}

id <- function(s, dist, model, km) paste(s, dist, model, km, sep = "|")
for (spec in list(c("all", "river_or_canal", "table2_national_water", "Table 2. Irrigated share, arid cells and distance to rivers or canals"),
                  c("all", "river", "table3_national_river", "Table 3. River-only comparison"),
                  c("coverage_ge_1pct", "river_or_canal", "table4_sensitivity_coverage", "Table 4. Sensitivity: provinces with at least 1% GMIA-NEXT coverage"))) {
  ids <- c(id(spec[1], spec[2], "M1", 5), id(spec[1], spec[2], "M2", 5),
           id(spec[1], spec[2], "M1", 10), id(spec[1], spec[2], "M2", 10))
  star_models(spec[3], ids, g$objects, spec[4], c("M1, 5 km", "M2, 5 km", "M1, 10 km", "M2, 10 km"),
              c("Arid", "Far (beyond cutoff)", "Arid x Far", "Constant"),
              "Irrigated share of cell (percentage points)", "Cutoff column gives the definition of Far.")
}
cids <- c(id("all", "river_or_canal", "Continuous M1", NA), id("all", "river_or_canal", "Continuous M2", NA),
          id("all", "river", "Continuous M1", NA), id("all", "river", "Continuous M2", NA))
star_models("table5_continuous", cids, g$objects, "Table 5. Continuous aridity index and log distance",
            c("Water M1", "Water M2", "River M1", "River M2"),
            c("Aridity index", "Log distance (km)", "Aridity index x log distance", "Constant"),
            "Irrigated share of cell (percentage points)", "Distance floor of 1 m before taking the natural log.")

# Cutoff choice: 5 km versus 10 km
fc <- g$fit[g$fit$model %in% c("M1", "M2"), ]
fc <- fc[order(fc$sample, fc$distance, fc$model, fc$cutoff_km), ]
fc$preferred_by_aic <- ave(fc$aic, fc$sample, fc$distance, fc$model, FUN = function(a) as.integer(a == min(a)))
write.csv(fc, "output/r_cutoff_fit_comparison.csv", row.names = FALSE)
fit_tab <- fc[, c("sample", "distance", "model", "cutoff_km", "r2", "adj_r2", "aic", "bic", "preferred_by_aic")]
for (v in c("r2", "adj_r2")) fit_tab[[v]] <- sprintf("%.6f", fit_tab[[v]])
for (v in c("aic", "bic")) fit_tab[[v]] <- formatC(fit_tab[[v]], format = "f", digits = 2, big.mark = ",")
both("table6_fit_comparison", fit_tab,
     summary = FALSE, rownames = FALSE, digits = 6, digit.separate = 0,
     title = "Table 6. Fit comparison of the 5 km and 10 km cutoffs")

# Two-tailed interaction tests and implied far-minus-near effects
it <- g$terms[g$terms$term %in% c("arid_x_far", "ai_x_log"), ]
write.csv(it, "output/r_interaction_tests.csv", row.names = FALSE)

# ------------------------------------------------------------------
# Southeast case: 10 m land-cover proxy
# ------------------------------------------------------------------
lc <- lc_models(d)
write.csv(lc$terms, "output/r_lc_terms.csv", row.names = FALSE)
write.csv(lc$fit, "output/r_lc_fit.csv", row.names = FALSE)
write.csv(lc$means, "output/r_case_means.csv", row.names = FALSE)
lid <- function(rule, km, model, group) paste(rule, km, model, group, sep = "|")
ids <- sapply(c("Tata + Zagora", "Tata Province", "Zagora Province"),
              function(gr) lid("hyper-arid", 10, "Case minus peer", gr))
star_models("table7_case_hyperarid_10km", ids, lc$objects,
            "Table 7. Tata and Zagora versus other provinces, hyper-arid cells beyond 10 km",
            c("Pooled", "Tata", "Zagora"), c("Case province", "Constant (peer mean)"),
            "2024 crop + tree share of cell (percentage points)", "Only one or two treated clusters: treat p values as descriptive.")
ids <- sapply(c("Tata + Zagora", "Tata Province", "Zagora Province"),
              function(gr) lid("arid", 10, "Case minus peer", gr))
star_models("table8_case_arid_10km", ids, lc$objects,
            "Table 8. Tata and Zagora versus other provinces, arid cells beyond 10 km",
            c("Pooled", "Tata", "Zagora"), c("Case province", "Constant (peer mean)"),
            "2024 crop + tree share of cell (percentage points)", "Only one or two treated clusters: treat p values as descriptive.")
ids <- c(lid("hyper-arid", 5, "Far minus near", "all"), lid("hyper-arid", 10, "Far minus near", "all"),
         lid("arid", 5, "Far minus near", "all"), lid("arid", 10, "Far minus near", "all"))
star_models("table9_lc_distance", ids, lc$objects, "Table 9. 2024 crop + tree share, far versus near cells",
            c("Hyper-arid 5 km", "Hyper-arid 10 km", "Arid 5 km", "Arid 10 km"),
            c("Far (beyond cutoff)", "Constant"), "2024 crop + tree share of cell (percentage points)",
            "Samples: cells below the aridity threshold with classified land cover.")
case_tab <- lc$means
both("table10_case_means", case_tab, summary = FALSE, rownames = FALSE, digits = 4,
     title = "Table 10. 2024 crop + tree cover: case and peer means beyond each cutoff")

# ------------------------------------------------------------------
# Check against the Python reference
# ------------------------------------------------------------------
ref <- function(f) read.csv(file.path("..", "tables", f), stringsAsFactors = FALSE, na.strings = "")
gk <- c("sample", "distance", "cutoff_km", "model")
lk <- c("rule", "cutoff_km", "model", "group")
vals <- list(estimate = "estimate", se_cluster = "se_cluster", p_cluster = "p_cluster")
cg <- compare_tables(g$terms, ref("v2_gmia_terms.csv") |> transform(term = term), c(gk, "term"), vals)
cl <- compare_tables(lc$terms, ref("v2_lc_terms.csv"), c(lk, "term"), vals)
fvals <- list(n = "n", r2 = "r2", adj_r2 = "adj_r2", aic_ref = "aic", bic_ref = "bic")
fg <- compare_tables(g$fit, ref("v2_gmia_fit.csv"), gk, fvals)
fl <- compare_tables(lc$fit, ref("v2_lc_fit.csv"), lk, fvals)
write.csv(cg, "output/reference_comparison_gmia_terms.csv", row.names = FALSE)
write.csv(cl, "output/reference_comparison_lc_terms.csv", row.names = FALSE)
write.csv(fg, "output/reference_comparison_gmia_fit.csv", row.names = FALSE)
write.csv(fl, "output/reference_comparison_lc_fit.csv", row.names = FALSE)

sink("output/reference_check.txt", split = TRUE)
cat("R (QGIS-built dataset) compared with the Python reference tables\n\n")
for (x in list(list("GMIA coefficients", cg), list("Land-cover coefficients", cl))) {
  z <- x[[2]]
  cat(x[[1]], ":", nrow(z), "terms\n")
  cat("  max |estimate difference| :", max(abs(z$estimate_diff)), "\n")
  cat("  max |cluster SE difference|:", max(abs(z$se_cluster_diff)), "\n")
  cat("  max |p difference|         :", max(abs(z$p_cluster_diff)), "\n")
  cat("  terms that change side of p = 0.05:",
      sum((z$p_cluster_r < .05) != (z$p_cluster_python < .05)), "\n\n")
}
for (x in list(list("GMIA fit", fg), list("Land-cover fit", fl))) {
  z <- x[[2]]
  cat(x[[1]], ": max |n diff|", max(abs(z$n_diff)), "| max |R2 diff|", max(abs(z$r2_diff)),
      "| max |AIC diff|", max(abs(z$aic_ref_diff)), "(statsmodels convention)\n")
}
cat("\nInteraction tests (R)\n")
print(it[, c("sample", "distance", "cutoff_km", "model", "estimate", "se_cluster", "p_cluster")],
      row.names = FALSE, digits = 6)
cat("\nCase means (R)\n"); print(lc$means, row.names = FALSE, digits = 4)
sink()
cat("Done. Tables are in output/.\n")
