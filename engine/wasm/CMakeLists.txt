add_library(hv_examples examples/linear_search.cpp)
target_include_directories(hv_examples PUBLIC .)
target_link_libraries(hv_examples PUBLIC hv::trace)

# The C interface JavaScript calls. Built on every platform so native warnings and clang-tidy cover it.
add_library(hv_wasm_api OBJECT api.cpp)
target_link_libraries(hv_wasm_api PUBLIC hv_examples hv_vector hv_hash_set hv_ring_buffer hv_array hv_string hv_string_view)

if(EMSCRIPTEN)
    # An ES module plus its .wasm, copied into the site's static assets.
    add_executable(heapview $<TARGET_OBJECTS:hv_wasm_api>)
    target_link_libraries(heapview PRIVATE hv_examples hv_vector hv_hash_set hv_ring_buffer hv_array hv_string hv_string_view)
    set_target_properties(heapview PROPERTIES SUFFIX ".mjs")
    target_link_options(heapview PRIVATE
        -sMODULARIZE
        -sEXPORT_ES6
        -sENVIRONMENT=web,node
        -sALLOW_MEMORY_GROWTH
        -sEXPORTED_FUNCTIONS=_hv_linear_search,_hv_vector_calls,_hv_hash_set_calls,_hv_ring_buffer_calls,_hv_array_calls,_hv_string_calls,_hv_string_view_calls
        -sEXPORTED_RUNTIME_METHODS=ccall,UTF8ToString)
    set(site_wasm "${PROJECT_SOURCE_DIR}/site/public/wasm")
    add_custom_command(TARGET heapview POST_BUILD
        COMMAND "${CMAKE_COMMAND}" -E make_directory "${site_wasm}"
        COMMAND "${CMAKE_COMMAND}" -E copy
            "$<TARGET_FILE:heapview>" "$<TARGET_FILE_DIR:heapview>/heapview.wasm" "${site_wasm}")
elseif(BUILD_TESTING)
    add_executable(hv_examples_tests tests/linear_search_test.cpp)
    target_link_libraries(hv_examples_tests PRIVATE hv_examples Catch2::Catch2WithMain)
    catch_discover_tests(hv_examples_tests)
endif()
