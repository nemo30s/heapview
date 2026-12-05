add_library(hv_trace src/trace.cpp)
add_library(hv::trace ALIAS hv_trace)
target_include_directories(hv_trace PUBLIC include)
target_link_libraries(hv_trace PUBLIC hv_options)

if(BUILD_TESTING)
    add_executable(hv_trace_tests tests/trace_test.cpp tests/scenario.cpp)
    target_link_libraries(hv_trace_tests PRIVATE hv::trace Catch2::Catch2WithMain)
    # Tests find their snapshots through repository-relative source paths, so they run from the root.
    catch_discover_tests(hv_trace_tests WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}")
endif()
