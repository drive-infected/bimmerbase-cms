# Снимок схемы пилота DT65

Генерируется командой `node inventory.js`. Во всех коллекциях дополнительно есть обязательный уникальный `catalogue_key`. Звёздочка отмечает обязательную связь. Стрелки соответствуют Strapi. Обратная связь указывает на имя исходного поля. Временный локализованный brief принадлежит только тесту REST.

## Коллекции

### source

| Поле | Тип или связь |
|---|---|
| `title` | string |
| `url` | string |
| `scope` | string |
| `origin` | string |
| `primary_document` | boolean |
| `citations` | oneToMany → citation.source |

### fact

| Поле | Тип или связь |
|---|---|
| `subject_type` | string |
| `subject_key` | string |
| `field_path` | string |
| `scope` | string |
| `grade` | A / B / C / D / E |
| `review_note` | text |
| `citations` | oneToMany → citation.fact |

### citation

| Поле | Тип или связь |
|---|---|
| `fact` ∗ | manyToOne → fact |
| `source` ∗ | manyToOne → source |
| `locator` | string |
| `observation` | text |
| `normalized` | string |
| `kind` | direct / support / context |

### car-series

| Поле | Тип или связь |
|---|---|
| `title` | string |
| `source` | manyToOne → source |
| `generations` | oneToMany → generation.series |

### generation

| Поле | Тип или связь |
|---|---|
| `series` | manyToOne → car-series |
| `ordinal` | integer |
| `source` | manyToOne → source |
| `developments` | oneToMany → development.generation |

### development

| Поле | Тип или связь |
|---|---|
| `generation` | manyToOne → generation |
| `designation` | string |
| `source` | manyToOne → source |
| `models` | oneToMany → vehicle-model.development |

### model-index

| Поле | Тип или связь |
|---|---|
| `designation` | string |
| `source` | manyToOne → source |
| `models` | oneToMany → vehicle-model.model_index |

### vehicle-model

| Поле | Тип или связь |
|---|---|
| `development` | manyToOne → development |
| `model_index` | manyToOne → model-index |
| `source` | manyToOne → source |
| `codes` | oneToMany → model-code.model |

### body-name

| Поле | Тип или связь |
|---|---|
| `title` | string |
| `body_type` | sedan / touring / coupe / convertible / hatchback / roadster / suv |
| `source` | manyToOne → source |
| `codes` | oneToMany → model-code.body_name |

### market

| Поле | Тип или связь |
|---|---|
| `title` | string |
| `source` | manyToOne → source |
| `codes` | oneToMany → model-code.market |

### plant

| Поле | Тип или связь |
|---|---|
| `title` | string |
| `city` | string |
| `source` | manyToOne → source |
| `assignments` | oneToMany → assembly.plant |

### model-code

| Поле | Тип или связь |
|---|---|
| `code` | string · unique |
| `model` | manyToOne → vehicle-model |
| `body_type` | sedan / touring / coupe / convertible / hatchback / roadster / suv |
| `body_name` | manyToOne → body-name |
| `market` | manyToOne → market |
| `drive_type` | RWD / FWD / AWD |
| `steering` | LHD / RHD |
| `start_month` | YYYY-MM |
| `end_month` | YYYY-MM |
| `production_count` | integer |
| `allocated_vins` | integer |
| `allocation_source` | manyToOne → source |
| `lci` | boolean |
| `source` | manyToOne → source |
| `assembly_sites` | oneToMany → assembly.model_code |
| `applications` | oneToMany → powertrain-application.model_code |

### assembly

| Поле | Тип или связь |
|---|---|
| `model_code` | manyToOne → model-code |
| `plant` | manyToOne → plant |
| `start_month` | YYYY-MM |
| `end_month` | YYYY-MM |
| `evidence` | direct / corroborated |
| `source` | manyToOne → source |

### engine-family

| Поле | Тип или связь |
|---|---|
| `designation` | string |
| `architecture` | tech.architecture |
| `geometry` | tech.geometry |
| `performance` | tech.performance |
| `technical_updates` | tech.update[] |
| `source` | manyToOne → source |
| `engines` | oneToMany → engine.family |

### engine

| Поле | Тип или связь |
|---|---|
| `designation` | string |
| `family` | manyToOne → engine-family |
| `base_engine` | manyToOne → engine |
| `revision_number` | integer |
| `performance_class` | string |
| `architecture` | tech.architecture |
| `geometry` | tech.geometry |
| `performance` | tech.performance |
| `source` | manyToOne → source |
| `variants` | oneToMany → engine.base_engine |
| `aliases` | oneToMany → engine-alias.engine |
| `applications` | oneToMany → powertrain-application.engine |

### engine-alias

| Поле | Тип или связь |
|---|---|
| `designation` | string |
| `engine` | manyToOne → engine |
| `source` | manyToOne → source |

### gearbox

| Поле | Тип или связь |
|---|---|
| `designation` | string |
| `manufacturer` | string |
| `manufacturer_designation` | string |
| `gear_count` | integer |
| `transmission_type` | manual / automatic / automated_manual / dual_clutch / cvt |
| `source` | manyToOne → source |
| `applications` | oneToMany → powertrain-application.gearbox |

### powertrain-application

| Поле | Тип или связь |
|---|---|
| `model_code` ∗ | manyToOne → model-code |
| `engine` ∗ | manyToOne → engine |
| `gearbox` | manyToOne → gearbox |
| `start_month` | YYYY-MM |
| `end_month` | YYYY-MM |
| `observed_month` | YYYY-MM |
| `engine_position` | string |
| `orientation` | string |
| `transmission_designation` | string |
| `condition_key` | string |
| `performance` | tech.performance |
| `vehicle` | tech.vehicle |
| `reference_vehicle` | tech.vehicle |
| `reference_scope` | string |
| `reference_source` | manyToOne → source |
| `engine_source` | manyToOne → source |
| `gearbox_source` | manyToOne → source |
| `source` | manyToOne → source |

## Компоненты tech

### architecture

| Поле | Тип или связь |
|---|---|
| `cylinders` | integer |
| `layout` | inline / v / flat |
| `fuel` | string |
| `valves_per_cylinder` | integer |
| `vanos` | none / single / double |

### geometry

| Поле | Тип или связь |
|---|---|
| `displacement_cc` | integer |
| `bore_mm` | decimal |
| `stroke_mm` | decimal |
| `compression_ratio` | decimal |

### performance

| Поле | Тип или связь |
|---|---|
| `power_ps` | integer |
| `power_kw` | decimal |
| `power_rpm` | integer |
| `torque_nm` | decimal |
| `torque_rpm` | integer |

### update

| Поле | Тип или связь |
|---|---|
| `designation` | string |
| `description` | text |
| `engines` | manyToMany → engine |

### vehicle

| Поле | Тип или связь |
|---|---|
| `length_mm` | integer |
| `width_mm` | integer |
| `height_mm` | integer |
| `wheelbase_mm` | integer |
| `mass_kg` | decimal |
| `mass_standard` | string |
| `acceleration_s` | decimal |
| `top_speed_kmh` | integer |
| `consumption_l_100km` | decimal |
| `cycle` | string |
